import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Server } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { exportSaved, runCli } from '../tools/google-saved-export.mjs';

const archiveUrl = 'https://storage.googleapis.com/fixture/archive.zip';
const emptyZip = Buffer.alloc(22);
emptyZip.writeUInt32LE(0x06054b50, 0);

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'placesvault-export-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const client = join(folder, 'oauth.json');
  await writeFile(client, JSON.stringify({ installed: { client_id: 'test.apps.googleusercontent.com', client_secret: 'fixture' } }));
  return { client, folder };
}

function authorizeFixture(t, respond) {
  const login = Promise.withResolvers();
  const originalFetch = globalThis.fetch;
  t.mock.method(console, 'log', line => {
    const url = /\n(https:\/\/accounts\.google\.com\/\S+)$/.exec(line)?.[1];
    if (url) login.resolve(new URL(url));
  });
  t.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(input);
    return url.hostname === '127.0.0.1' ? originalFetch(url, options) : respond(url, options);
  });
  return login.promise;
}

function callback(login, { path = '/oauth', state = login.searchParams.get('state'), code = 'approved' } = {}) {
  const redirect = new URL(login.searchParams.get('redirect_uri'));
  redirect.pathname = path;
  redirect.searchParams.set('state', state);
  if (code) redirect.searchParams.set('code', code);
  return redirect;
}

test('OAuth, refresh, pending polling, and multiple archives complete with an atomic final ZIP name', async t => {
  const { client, folder } = await fixture(t);
  let auth;
  let reads = 0;
  let refreshes = 0;
  const login = authorizeFixture(t, (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url.hostname === 'oauth2.googleapis.com') {
      assert.equal(options.body.get('client_secret'), 'fixture');
      if (options.body.get('grant_type') === 'refresh_token') {
        assert.equal(options.body.get('refresh_token'), 'refresh-fixture');
        refreshes += 1;
        return Response.json({ access_token: 'fresh' });
      }
      assert.equal(options.body.get('code'), 'approved');
      const digest = createHash('sha256').update(options.body.get('code_verifier')).digest('base64url');
      assert.equal(digest, auth.searchParams.get('code_challenge'));
      return Response.json({ access_token: 'stale', expires_in: 1, refresh_token: 'refresh-fixture' });
    }
    if (url.hostname === 'storage.googleapis.com') return new Response(emptyZip);
    assert.equal(options.headers.Authorization, 'Bearer fresh');
    if (url.pathname.endsWith(':initiate')) {
      assert.deepEqual(JSON.parse(options.body), { resources: ['saved.collections'] });
      return Response.json({ archiveJobId: 'test_job' });
    }
    assert.match(url.pathname, /test_job\/portabilityArchiveState$/);
    reads += 1;
    return Response.json(reads === 1 ? { state: 'IN_PROGRESS' } : { state: 'COMPLETE', urls: [archiveUrl, archiveUrl] });
  });
  const running = exportSaved(client, folder, null, new AbortController().signal, 0);
  auth = await login;
  assert.equal((await fetch(callback(auth, { path: '/wrong' }))).status, 404);
  assert.equal((await fetch(callback(auth), { method: 'POST' })).status, 404);
  assert.equal((await fetch(callback(auth, { state: 'other' }))).status, 400);
  assert.equal((await fetch(callback(auth))).status, 200);
  await running;
  assert.equal(reads, 2);
  assert.equal(refreshes, 1);
  const output = (await readdir(folder)).find(name => name.startsWith('PlacesVault-'));
  const zipNames = ['PlacesVault-Google-Saved-1.zip', 'PlacesVault-Google-Saved-2.zip'];
  assert.deepEqual((await readdir(join(folder, output))).sort(), zipNames);
  assert.deepEqual(await readFile(join(folder, output, zipNames[1])), emptyZip);
});

test('authorization denial and cancellation never reach the Google API', async t => {
  await t.test('denied', async t => {
    const { client, folder } = await fixture(t);
    const login = authorizeFixture(t, () => assert.fail('requested Google after denial'));
    const running = exportSaved(client, folder, undefined, new AbortController().signal);
    const rejected = assert.rejects(running, /onayı tamamlanmadı/);
    await fetch(callback(await login, { code: '' }));
    await rejected;
  });
  await t.test('cancel while waiting', async t => {
    const { client, folder } = await fixture(t);
    const login = authorizeFixture(t, () => assert.fail('requested Google after cancellation'));
    const cancel = new AbortController();
    const running = exportSaved(client, folder, undefined, cancel.signal);
    const rejected = assert.rejects(running, /bekleme süresi/);
    await login;
    cancel.abort();
    await rejected;
    await assert.rejects(exportSaved(client, folder, undefined, cancel.signal), { name: 'AbortError' });
  });
  await t.test('cancel while the local callback server starts', async t => {
    const { client, folder } = await fixture(t);
    authorizeFixture(t, () => assert.fail('requested Google after cancellation'));
    const cancel = new AbortController();
    const listen = Server.prototype.listen;
    t.mock.method(Server.prototype, 'listen', function (...args) {
      cancel.abort();
      return listen.apply(this, args);
    });
    await assert.rejects(exportSaved(client, folder, undefined, cancel.signal), /bekleme süresi/);
  });
});

test('archive job decisions distinguish API errors, incomplete jobs, and invalid or truncated downloads', async t => {
  const cases = [
    ['token denied', { token: () => new Response(null, { status: 403 }) }, /HTTP 403/],
    ['no access token', { token: () => Response.json({ expires_in: 3600 }) }, /erişim izni/],
    ['server job failed', { state: { state: 'FAILED' } }, /hazırlanamadı/],
    ['no archive URLs', { state: { state: 'COMPLETE', urls: [] } }, /hazırlanamadı/],
    ['missing job ID', { resume: false, state: {} }, /iş kimliği/],
    ['unknown download host', { urls: ['https://example.test/invalid.zip'] }, /Cloud Storage/],
    ['cleartext download', { urls: ['http://storage.googleapis.com/zip'] }, /Cloud Storage/],
    ['unsuccessful download', { download: () => new Response(null, { status: 404 }) }, /HTTP 404/],
    ['empty response body', { download: () => new Response(null) }, /indirilemedi/],
    ['wrong file signature', { download: () => new Response('Error response') }, /ZIP dosyası/],
    ['truncated download', { download: () => new Response(Buffer.from([0x50, 0x4b, 0x03, 0x04])) }, /ZIP dosyası/],
  ];
  for (const [label, { token, state, resume = true, urls = [archiveUrl], download }, pattern] of cases) await t.test(label, async t => {
    const { client, folder } = await fixture(t);
    const login = authorizeFixture(t, url => {
      if (url.hostname === 'oauth2.googleapis.com') return token?.() || Response.json({ access_token: 'fixture' });
      if (url.hostname === 'storage.googleapis.com') return download?.() || new Response(emptyZip);
      return Response.json(state || { state: 'COMPLETE', urls });
    });
    const running = exportSaved(client, folder, resume ? 'existing-job' : undefined, new AbortController().signal);
    const rejected = assert.rejects(running, pattern);
    await fetch(callback(await login));
    await rejected;
    for (const output of (await readdir(folder)).filter(name => name.startsWith('PlacesVault-'))) {
      assert.deepEqual(await readdir(join(folder, output)), []);
    }
  });
});

test('CLI validates arguments before the Google flow and cleans up its signal listener', async t => {
  const { client, folder } = await fixture(t);
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const listeners = process.listenerCount('SIGINT');
  assert.equal(await runCli([]), 0);
  assert.equal(await runCli([client, folder, 'invalid/job']), 1);
  await writeFile(client, '{}');
  assert.equal(await runCli([client, folder]), 1);
  await writeFile(client, 'bad JSON');
  assert.equal(await runCli([client, folder]), 1);
  assert.equal(process.listenerCount('SIGINT'), listeners);
});

test('CLI entry point and signal handling distinguish help, success, and Ctrl-C', async t => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/google-saved-export.mjs'], { cwd: new URL('../', import.meta.url) });
  assert.match(stdout, /Kullanım/);
  await t.test('successful resume with a ZIP comment', async t => {
    const { client, folder } = await fixture(t);
    const comment = Buffer.from('archive comment');
    const zip = Buffer.concat([emptyZip, comment]);
    zip.writeUInt16LE(comment.length, 20);
    const login = authorizeFixture(t, url => {
      if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'fixture', expires_in: 60 });
      if (url.hostname === 'fixture.storage.googleapis.com') return new Response(zip);
      return Response.json({ state: 'COMPLETE', urls: ['https://fixture.storage.googleapis.com/archive.zip'] });
    });
    const running = runCli([client, folder, 'existing-job']);
    await fetch(callback(await login));
    assert.equal(await running, 0);
    const saved = (await readdir(folder)).find(path => path.startsWith('PlacesVault-'));
    assert.deepEqual(await readFile(join(folder, saved, 'PlacesVault-Google-Saved-1.zip')), zip);
  });
  await t.test('Ctrl-C before OAuth', async t => {
    const { client, folder } = await fixture(t);
    const login = authorizeFixture(t, () => assert.fail('requested Google after SIGINT'));
    const messages = [];
    t.mock.method(console, 'error', value => messages.push(value));
    const running = runCli([client, folder]);
    await login;
    process.emit('SIGINT');
    assert.equal(await running, 130);
    assert.match(messages[0], /durduruldu/);
  });
});
