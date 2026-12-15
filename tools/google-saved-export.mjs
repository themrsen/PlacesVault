import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, open, readFile, rename, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const resource = 'saved.collections';
const scope = `https://www.googleapis.com/auth/dataportability.${resource}`;
const api = 'https://dataportability.googleapis.com/v1';
const tokenUrl = 'https://oauth2.googleapis.com/token';
const jobId = /^[a-zA-Z0-9_-]+$/;

async function authorize(clientId, signal) {
  signal.throwIfAborted();
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const { promise, resolve: approve, reject } = Promise.withResolvers();
  let redirect;
  let accepted = false;
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (request.method !== 'GET' || !/^\/oauth(?:[?]|$)/.test(request.url) || request.headers.host !== new URL(redirect).host) {
      response.writeHead(404).end();
      return;
    }
    const url = new URL(request.url, redirect);
    if (accepted || url.searchParams.get('state') !== state) {
      response.writeHead(400).end('Bu Google onayı geçerli değil. Terminaldeki bağlantıyı aç.');
      return;
    }
    accepted = true;
    const code = url.searchParams.get('code');
    response.end(code ? 'Google onayı alındı. Bu sekmeyi kapatıp terminale dönebilirsin.' : 'Google onayı tamamlanmadı.');
    if (code) approve({ code, verifier, redirect });
    else reject(new Error('Google onayı tamamlanmadı.'));
  });
  await new Promise((ready, failed) => {
    server.once('error', failed);
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${server.address().port}/oauth`;
      ready();
    });
  });
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code',
    scope, state, code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' });
  console.log(`Google’da tek seferlik onay için bu bağlantıyı aç.\n${auth.href}`);
  const listening = AbortSignal.any([signal, AbortSignal.timeout(600000)]);
  const stop = () => reject(new Error('Google onayı için bekleme süresi sona erdi.'));
  listening.addEventListener('abort', stop, { once: true });
  if (listening.aborted) stop();
  try {
    return await promise;
  } finally {
    listening.removeEventListener('abort', stop);
    server.close();
    server.closeAllConnections();
  }
}

async function jsonRequest(url, options, signal) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) });
  if (!response.ok) throw new Error(`Google isteği tamamlanmadı (HTTP ${response.status}).`);
  return response.json();
}

async function saveArchive(url, folder, index, signal) {
  const address = new URL(url);
  if (address.protocol !== 'https:' || address.username || address.password ||
    !/^(?:[\w.-]+\.)?storage\.googleapis\.com$/.test(address.hostname)) {
    throw new Error('Google arşivi için geçerli bir Cloud Storage adresi gelmedi.');
  }
  const output = join(folder, `PlacesVault-Google-Saved-${index}.zip`);
  const partial = `${output}.part`;
  const response = await fetch(address, { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(300000)]) });
  if (!response.ok || !response.body) throw new Error(`Google arşivi indirilemedi (HTTP ${response.status}).`);
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(partial, { flags: 'wx', mode: 0o600 }), { signal });
    const file = await open(partial, 'r');
    try {
      const { size } = await file.stat();
      const signature = Buffer.alloc(4);
      const { bytesRead } = await file.read(signature);
      const tail = Buffer.alloc(Math.min(size, 65557));
      await file.read(tail, 0, tail.length, size - tail.length);
      let end = tail.length - 22;
      while (end >= 0 && (tail.readUInt32LE(end) !== 0x06054b50 || end + 22 + tail.readUInt16LE(end + 20) !== tail.length)) {
        end -= 1;
      }
      if (bytesRead !== 4 || ![0x04034b50, 0x06054b50].includes(signature.readUInt32LE()) || end < 0) {
        throw new Error('Google’dan gelen arşiv bir ZIP dosyası olarak açılamadı.');
      }
    } finally {
      await file.close();
    }
    await rename(partial, output);
  } finally {
    await rm(partial, { force: true });
  }
  console.log(output);
}

export async function exportSaved(clientFile, target, job, signal, pollDelay = 5 * 60000) {
  if (job && !jobId.test(job)) throw new Error('Geçerli bir Google arşiv iş kimliği bulunamadı.');
  let installed;
  try {
    ({ installed } = JSON.parse(await readFile(clientFile, 'utf8')));
  } catch {
    throw new Error('OAuth istemci JSON’u okunamadı. Dosya yolunu ve biçimini kontrol et.');
  }
  const { client_id, client_secret } = installed || {};
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client_id || '') || typeof client_secret !== 'string' || !client_secret) {
    throw new Error('Google Cloud’dan indirilen Masaüstü OAuth istemci JSON’unu seç.');
  }
  const grant = await authorize(client_id, signal);
  const token = parameters => jsonRequest(tokenUrl, { method: 'POST',
    body: new URLSearchParams({ client_id, client_secret, ...parameters }) }, signal);
  let credentials = await token({ grant_type: 'authorization_code', code: grant.code,
    redirect_uri: grant.redirect, code_verifier: grant.verifier });
  let expires = Date.now() + (Number(credentials.expires_in) || 3600) * 1000;
  const refreshToken = credentials.refresh_token;
  const request = async (path, body) => {
    if (refreshToken && Date.now() >= expires - 60000) {
      credentials = await token({ grant_type: 'refresh_token', refresh_token: refreshToken });
      expires = Date.now() + (Number(credentials.expires_in) || 3600) * 1000;
    }
    if (!credentials.access_token) throw new Error('Google geçerli bir erişim izni vermedi.');
    const headers = { Authorization: `Bearer ${credentials.access_token}`, 'Content-Type': 'application/json' };
    return jsonRequest(`${api}/${path}`, { headers, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }, signal);
  };

  if (!job) {
    const started = await request('portabilityArchive:initiate', { resources: [resource] });
    job = started.archiveJobId;
  }
  if (!jobId.test(job || '')) throw new Error('Geçerli bir Google arşiv iş kimliği bulunamadı.');
  console.log(`Google arşivi hazırlanıyor. İş kimliği ${job}`);
  let result;
  do {
    result = await request(`archiveJobs/${job}/portabilityArchiveState`);
    if (result.state === 'IN_PROGRESS') await wait(pollDelay, undefined, { signal });
  } while (result.state === 'IN_PROGRESS');
  if (result.state !== 'COMPLETE' || !result.urls?.length) throw new Error('Google arşivi hazırlanamadı.');
  const folder = await mkdtemp(join(resolve(target), 'PlacesVault-'));
  for (const [index, url] of result.urls.entries()) await saveArchive(url, folder, index + 1, signal);
  console.log('İndirilen ZIP dosyalarını PlacesVault’ta Arşive ekle üzerinden seç.');
}

export async function runCli([clientFile, target, job]) {
  if (!clientFile || !target) {
    console.log('Kullanım\nnode tools/google-saved-export.mjs <OAuth-JSON> <hedef-klasör> [Google-iş-kimliği]');
    return 0;
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  let code = 0;
  try {
    await exportSaved(clientFile, target, job, controller.signal);
  } catch (error) {
    console.error(controller.signal.aborted ? 'Yerel indirme durduruldu.' : error.message);
    code = controller.signal.aborted ? 130 : 1;
  } finally {
    process.removeListener('SIGINT', stop);
  }
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runCli(process.argv.slice(2));
}
