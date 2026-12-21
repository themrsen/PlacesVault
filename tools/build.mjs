import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = new URL('../', import.meta.url);
const localImport = /^import .* from '((?:\.\/|\.\.\/vendor\/)[\w/-]+\.mjs)';$/gm;
const hash = content => `'sha256-${createHash('sha256').update(content).digest('base64')}'`;
const policy = (source, policies) => Object.entries(policies)
  .reduce((page, [name, value]) => page.replace(`/* PLACESVAULT_${name}_POLICY */`, () => value), source);
// The map talks to OpenFreeMap for its pictures. The extension runs MapLibre and its worker from its own files; the
// single file fetches them from jsDelivr, checks them and runs them from memory (blob:), and MapLibre starts its worker
// from a data: address there because a page opened from disk has no origin of its own.
const mapTiles = 'https://tiles.openfreemap.org';

// Follows the imports from the page's entry module, so a new module can't be left out of the offline file.
// Each module comes after the modules it imports.
async function moduleSources(read, root) {
  const sources = [];
  const seen = new Set();
  const visit = async path => {
    if (seen.has(path.href)) return;
    seen.add(path.href);
    const source = await read(path);
    for (const [, dependency] of source.matchAll(localImport)) await visit(new URL(dependency, path));
    sources.push(source);
  };
  await visit(new URL('src/app.mjs', root));
  return sources;
}

export async function build({ root = project, check = false } = {}) {
  const read = path => readFile(new URL(path, root), 'utf8');
  const [page, tokens, styles, modules, qrLicense] = await Promise.all([
    read('src/page.html'), read('src/tokens.css'), read('src/styles.css'), moduleSources(read, root),
    read('vendor/qrcode-generator/LICENSE.txt'),
  ]);

  // Keep the normal ES module sources and package them for offline file:// use.
  const javascript = modules.map(source => source
    .replace(/^import .*;\n/gm, '')
    .replace(/^export default \w+;\n/gm, '')
    .replace(/^export /gm, '')).join('\n');
  if (/<\/script/i.test(javascript)) throw new Error('Escape the script closing tag before building.');
  const script = `\n'use strict';\n/* QR Code Generator for JavaScript\n${qrLicense}*/\n(() => {\n${javascript}\n})();\n`;
  const style = `\n${tokens}\n${styles}`;
  const html = policy(page, { SCRIPT: `${hash(script)} blob:`, STYLE: hash(style),
    CONNECT: `${mapTiles} https://cdn.jsdelivr.net blob:`, WORKER: 'blob: data:' })
    .replace('/* PLACESVAULT_STYLES */', () => style)
    .replace('/* PLACESVAULT_SCRIPT */', () => script);
  const archive = policy(page, { SCRIPT: "'self'", STYLE: "'self'", CONNECT: mapTiles, WORKER: "'self'" })
    .replace('<style>/* PLACESVAULT_STYLES */</style>', '<link rel="stylesheet" href="../src/tokens.css">\n  <link rel="stylesheet" href="../src/styles.css">')
    .replace('<script>/* PLACESVAULT_SCRIPT */</script>', '<script type="module" src="../src/app.mjs"></script>');

  const stale = [];
  for (const [path, content] of [['PlacesVault.html', html], ['extension/archive.html', archive]]) {
    if (check) {
      if (await read(path).catch(() => null) !== content) stale.push(path);
    } else await writeFile(new URL(path, root), content);
  }
  return stale;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stale = await build({ check: process.argv.includes('--check') });
  for (const path of stale) console.error(`${path} is out of date. Run node tools/build.mjs.`);
  if (stale.length) process.exitCode = 1;
}
