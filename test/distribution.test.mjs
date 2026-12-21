import assert from 'node:assert/strict';
import { execFile as launch } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { build } from '../tools/build.mjs';

const execFile = promisify(launch);
const root = new URL('../', import.meta.url);

test('checked-in distributions match source and the offline content policy hashes the exact assets', async () => {
  await execFile(process.execPath, ['tools/build.mjs', '--check'], { cwd: root });
  const [standalone, extension] = await Promise.all([
    readFile(new URL('PlacesVault.html', root), 'utf8'), readFile(new URL('extension/archive.html', root), 'utf8'),
  ]);
  const script = standalone.match(/<script>([\s\S]+)<\/script>/u)[1];
  const style = standalone.match(/<style>([\s\S]+)<\/style>/u)[1];
  for (const [directive, content] of [['script-src', script], ['style-src', style]]) {
    assert.ok(standalone.includes(`${directive} 'sha256-${createHash('sha256').update(content).digest('base64')}'`));
  }
  assert.doesNotThrow(() => new Script(script));
  assert.match(extension, /<script type="module" src="\.\.\/src\/app\.mjs"><\/script>/u);
  // The map may reach only OpenFreeMap, and the single file also jsDelivr for MapLibre, which it runs from memory.
  const policy = page => Object.fromEntries(page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/u)[1]
    .split('; ').map(rule => [rule.split(' ')[0], rule.split(' ').slice(1).join(' ')]));
  const offline = policy(standalone);
  const packaged = policy(extension);
  assert.match(offline['script-src'], /^'sha256-[\w+/=]+' blob:$/u);
  assert.equal(offline['connect-src'], 'https://tiles.openfreemap.org https://cdn.jsdelivr.net blob:');
  assert.equal(offline['worker-src'], 'blob: data:');
  assert.deepEqual([packaged['script-src'], packaged['connect-src'], packaged['worker-src']], ["'self'", 'https://tiles.openfreemap.org', "'self'"]);
  for (const rules of [offline, packaged]) {
    assert.equal(rules['img-src'], 'data: blob: https://tiles.openfreemap.org');
    assert.equal(rules['default-src'], "'none'");
  }

  // Every name a module imports from another source module is declared in the offline file.
  const sources = await Promise.all((await readdir(new URL('src/', root))).filter(name => name.endsWith('.mjs'))
    .map(name => readFile(new URL(`src/${name}`, root), 'utf8')));
  const imported = sources.flatMap(source => [...source.matchAll(/^import \{([^}]+)\} from '\.\/[\w-]+\.mjs';$/gm)])
    .flatMap(([, names]) => names.split(',').map(name => name.trim()));
  assert.ok(imported.includes('deletePlaces'));
  for (const name of new Set(imported)) {
    assert.match(script, new RegExp(`^(?:async )?(?:function|const|let|class) ${name}\\b`, 'm'), `${name} is missing from PlacesVault.html`);
  }
});

test('stale or absent build products fail check mode and can be rebuilt in an isolated copy', async t => {
  const work = await mkdtemp(join(tmpdir(), 'placesvault-build-test-'));
  t.after(() => rm(work, { recursive: true, force: true }));
  await mkdir(join(work, 'extension'));
  await cp(new URL('src/', root), join(work, 'src'), { recursive: true });
  await cp(new URL('vendor/qrcode-generator/', root), join(work, 'vendor/qrcode-generator'), { recursive: true });
  await writeFile(join(work, 'PlacesVault.html'), 'stale');
  const isolated = pathToFileURL(`${work}${sep}`);
  assert.deepEqual(await build({ root: isolated, check: true }), ['PlacesVault.html', 'extension/archive.html']);
  assert.deepEqual(await build({ root: isolated }), []);
  assert.deepEqual(await build({ root: isolated, check: true }), []);
  await writeFile(join(work, 'src/quick-add.mjs'), 'const invalid = "</script>";');
  await assert.rejects(build({ root: isolated }), /Escape the script closing tag/);
});

test('the build CLI exits unsuccessfully when a generated artifact differs from its source', async () => {
  const fixture = `import {syncBuiltinESMExports} from 'node:module';
    import files from 'node:fs/promises';
    const read = files.readFile;
    files.readFile = async (file, ...options) => file.pathname?.endsWith('/PlacesVault.html') ? 'stale' : read(file, ...options);
    syncBuiltinESMExports();`;
  const hook = `data:text/javascript,${encodeURIComponent(fixture)}`;
  await assert.rejects(execFile(process.execPath, ['--import', hook, 'tools/build.mjs', '--check'], { cwd: root }),
    error => error.code === 1 && /PlacesVault\.html is out of date/.test(error.stderr));
});
