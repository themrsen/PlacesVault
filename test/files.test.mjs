import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFiles } from '../src/files.mjs';
import { fileImportInfo, importStatus, recordImport } from '../src/history.mjs';
import { emptyVault } from '../src/places.mjs';
import { planTakeout } from '../src/takeout.mjs';
import { setGlobals } from './helpers/environment.mjs';
import { zipFile } from './helpers/zip.mjs';

test('a Takeout ZIP reads Maps data and isolates a broken entry', async () => {
  const archive = zipFile([
    ['Takeout/Saved/Favorites.csv', 'Title,URL,Note,Tags,Comment\nPark,https://maps.google.com/?cid=1,,,'],
    ['Takeout/Maps (your places)/Reviews.json', '{"type":"FeatureCollection","features":[]}'],
    ['Takeout/Play Store/Reviews.json', 'Unrelated content'],
    ['Takeout/Saved/.Hidden.csv', 'Hidden entry'],
    ['Takeout/Saved/Unreadable.csv', 'Unrecognized header'],
  ]);
  const progress = [];
  const result = await readFiles([archive], { onProgress: update => progress.push(update), signal: new AbortController().signal });
  assert.equal(result.takeout.places.length, 1);
  assert.deepEqual(result.issues.map(issue => issue.name), ['Unreadable.csv']);
  assert.equal(progress.at(-1).entries, 3);
});

test('a Google Saved pilot ZIP reads a collection and ignores non-Maps saved links', async () => {
  const archive = zipFile([
    ['Hafta sonu.csv', 'Liste açıklaması\n\nTitle,URL,Note,Tags,Comment\nTest parkı,https://maps.google.com/?cid=1,Su al,,\nWeb sayfası,https://example.org/page,,,\nBağlantısız kayıt,,,,'],
    ['image.html', '<p>İlgisiz içerik</p>'],
  ], 'PlacesVault-Google-Saved-1.zip');
  const result = await readFiles([archive]);
  const [place] = result.takeout.places;
  assert.equal(result.takeout.places.length, 1);
  assert.deepEqual(place.lists, ['Hafta sonu']);
  assert.deepEqual(place.sourceNotes, [{ list: 'Hafta sonu', text: 'Su al' }]);
  assert.deepEqual(result.issues, []);
  assert.equal(result.skipped, 0);
  assert.equal(result.filtered, 2);
});

test('a Google API manifest and filtered records leave a complete import receipt', async () => {
  const places = zipFile([['Weekend.csv', 'Title,URL,Note,Tags,Comment\nPark,https://maps.google.com/?cid=1,,,\nPage,https://example.test/,,,', { method: 0 }]],
    'PlacesVault-Google-Saved-1.zip');
  const manifest = zipFile([['Portability/archive_browser.json', '{}']], 'PlacesVault-Google-Saved-2.zip');
  const batch = await readFiles([places, manifest]);
  const vault = emptyVault();
  const plan = planTakeout(vault, batch);
  const history = recordImport(vault, plan.vault, { ...fileImportInfo([places, manifest], batch), added: plan.summary.added });
  const [entry] = history.importHistory;
  assert.equal(entry.source, 'google-saved');
  assert.equal(entry.filtered, 1);
  assert.equal(entry.issues, 0);
  assert.equal(entry.added, 1);
  assert.equal(importStatus(entry), 'Tamamlandı');
  assert.deepEqual((await readFiles([manifest])).issues, []);
  const unknown = zipFile([['readme.txt', 'No collection']], 'PlacesVault-Google-Saved-3.zip');
  assert.equal((await readFiles([unknown])).issues.length, 1);
});

test('ZIP decisions distinguish valid entries, unsupported formats, and corrupt data', async t => {
  const csv = 'Name,Rating\nPark,4.7';
  const cases = [
    ['stored', { method: 0 }, true], ['compressed', { method: 8 }, true],
    ['encrypted', { flags: 1 }, /parola/], ['unsupported compression', { method: 12 }, /ZIP arşivi/],
    ['bad checksum', { checksum: 0 }, /ZIP arşivi/], ['too few declared bytes', { expanded: 2 }, /ZIP arşivi/],
    ['too many declared bytes', { expanded: 100 }, /ZIP arşivi/], ['oversize entry', { expanded: 24 * 1024 * 1024 + 1 }, /24 MB/],
    ['stored entry length mismatch', { method: 0, expanded: 1 }, /ZIP arşivi/],
  ];
  for (const [label, options, expected] of cases) await t.test(label, async () => {
    const result = await readFiles([zipFile([['Places.csv', csv, options]], 'Places.zip')]);
    assert.equal(result.places.length, expected === true ? 1 : 0);
    if (expected === true) assert.deepEqual(result.issues, []);
    else assert.match(result.issues[0].message, expected);
  });
});

test('file and batch size limits accept their upper boundary and reject the next byte', async () => {
  const max = 24 * 1024 * 1024;
  const input = (size, name = 'Places.csv') => ({ size, name, text: async () => 'Name,Rating\nPark,4.7' });
  const result = await readFiles([input(max), input(max + 1, 'Over.csv'), input(max), input(16 * 1024 * 1024), input(1, 'Batch.csv')]);
  assert.equal(result.places.length, 3);
  assert.deepEqual(result.issues.map(issue => issue.name), ['Over.csv', 'Batch.csv']);
  assert.match(result.issues[1].message, /64 MB/);
  assert.match((await readFiles([input(0, 'Unknown.txt')])).issues[0].message, /GeoJSON/);
});

test('ZIP directory checks handle comments, inconsistent metadata and low byte counts', async t => {
  const zip = zipFile([['Places.csv', 'Name,Rating\nPark,4.7']], 'Places.zip');
  const bytes = Buffer.from(await zip.arrayBuffer());
  const footer = bytes.length - 22;
  const central = bytes.readUInt32LE(footer + 16);
  const comment = Buffer.from('ZIP comment');
  const commented = Buffer.concat([bytes, comment]);
  commented.writeUInt16LE(comment.length, footer + 20);
  assert.equal((await readFiles([new File([commented], 'Comment.zip')])).places.length, 1);
  const cases = [
    ['multidisk', '16', footer + 4, 1], ['split directory', '16', footer + 6, 1],
    ['ZIP64 entry count', '16', footer + 10, 65535], ['ZIP64 directory size', '32', footer + 12, 0xffffffff],
    ['ZIP64 directory offset', '32', footer + 16, 0xffffffff], ['multidisk entry count', '16', footer + 8, 2],
    ['too large directory', '32', footer + 12, bytes.length], ['incorrect central signature', '32', central, 0],
    ['incorrect central name size', '16', central + 28, 0xffff], ['entry is on another disk', '16', central + 34, 1],
    ['incorrect local signature', '32', 0, 0], ['local compression mismatch', '16', 8, 0],
    ['local encrypted flag', '16', 6, 1], ['file outside data section', '32', central + 42, central],
    ['wrong local data offset', '16', 28, 0xffff],
  ];
  for (const [label, bits, offset, value] of cases) await t.test(label, async () => {
    const changed = Buffer.from(bytes);
    changed[`writeUInt${bits}LE`](value, offset);
    const result = await readFiles([new File([changed], 'Changed.zip')]);
    assert.equal(result.issues.length, 1);
    assert.deepEqual(result.places, []);
  });
  assert.equal((await readFiles([new File(['short'], 'Short.zip')])).issues.length, 1);
});

test('ZIP extraction reports a missing decompressor and responds to cancellation during streaming', async t => {
  const zip = zipFile([['Places.csv', 'Name,Rating\nPark,4.7']], 'Places.zip');
  await t.test('decompression unsupported', async t => {
    setGlobals(t, { DecompressionStream: undefined });
    const result = await readFiles([zip], { signal: new AbortController().signal });
    assert.match(result.issues[0].message, /Bu tarayıcı ZIP açamıyor/);
  });
  await t.test('interrupted decompression', async t => {
    const controller = new AbortController();
    setGlobals(t, { DecompressionStream: class {
      constructor() { return new TransformStream({ transform() { controller.abort(); } }); }
    } });
    await assert.rejects(readFiles([zip], { signal: controller.signal }), { name: 'AbortError' });
  });
});

test('cancelling a multi-file read rejects the entire draft', async () => {
  const files = ['first.csv', 'second.csv'].map(name => new File(['Name,Rating\nPark,4.7'], name));
  const controller = new AbortController();
  const operation = readFiles(files, {
    signal: controller.signal,
    onProgress({ current }) { if (current === 2) controller.abort(); },
  });
  await assert.rejects(operation, { name: 'AbortError' });
});

test('a PlacesVault backup has its own schema even when selected as a Takeout review file', async () => {
  const content = JSON.stringify({ format: 'placesvault-v1', places: [{ name: 'Park' }], categories: ['Weekend'] });
  const result = await readFiles([new File([content], 'Reviews.json')], { takeout: true });
  assert.equal(result.takeout, null);
  assert.equal(result.places.length, 1);
  assert.deepEqual(result.categories, ['Weekend']);
});
