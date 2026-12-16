import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileImportInfo, importStatus, mergeImportHistory, recordImport } from '../src/history.mjs';
import { readFiles } from '../src/files.mjs';
import { emptyVault, makePlace, mergeImport } from '../src/places.mjs';

const start = emptyVault();
const first = {
  id: 'attempt-one', date: 1765000000000, source: 'maps', sourceKey: 'maps-list-one',
  title: 'Want to go', initialExpected: 540, expected: 540, read: 511, added: 511,
};
const next = { ...first, id: 'attempt-two', date: first.date + 60000, read: 540, added: 29, matched: 511 };

test('a later run of the same stable list keeps the previous observation and its own new-place count', () => {
  const interrupted = recordImport(start, start, first);
  const complete = recordImport(interrupted, start, next);
  const [last, previous] = complete.importHistory;
  assert.equal(importStatus(previous), 'Kısmi aktarma');
  assert.equal(importStatus(last), 'Tamamlandı');
  assert.equal(last.previousRead, 511);
  assert.equal(last.expected - last.previousRead, 29);
  assert.equal(last.added, 29);
  assert.equal(recordImport(complete, start, next).importHistory.length, 2);
});

test('same-name lists, unknown identity and changed totals do not infer missing places filled', () => {
  const interrupted = recordImport(start, start, first);
  for (const changes of [{ sourceKey: 'other-list' }, { sourceKey: '' }, { expected: 542 }]) {
    const [last] = recordImport(interrupted, start, { ...next, ...changes }).importHistory;
    assert.equal(last.previousRead, null);
  }
  assert.equal(importStatus({ ...first, expected: null }), 'Okuma bitti');
  assert.equal(importStatus({ ...first, read: 543 }), 'Sayı uyuşmadı');
});

test('file history counts rows separately from new archive records and restores alongside a backup', async () => {
  const testFile = new File(['Name,Lists\nPark,Weekend\nCafe,Weekend'], 'Places.csv');
  const batch = await readFiles([testFile]);
  const info = fileImportInfo([testFile], batch);
  assert.equal(info.read, 2);
  assert.deepEqual(info.lists, [{ name: 'Weekend', read: 2 }]);
  const older = recordImport(start, start, first);
  const backup = new File([JSON.stringify({ format: 'placesvault-v1', places: [makePlace({ name: 'Park' })], importHistory: older.importHistory })], 'Backup.json');
  const restored = await readFiles([backup]);
  assert.deepEqual(restored.importHistory, older.importHistory);
  assert.deepEqual(mergeImportHistory(older.importHistory, restored.importHistory), older.importHistory);
  assert.deepEqual(mergeImportHistory([{ ...first, id: undefined }, { ...first, date: Infinity }]), []);
});

test('import coverage counts unique saved records after merging and survives a history backup', async () => {
  const saved = makePlace({
    name: 'Saklı yer', mapsUrl: 'https://www.google.com/maps?cid=1', latitude: 0, longitude: 0,
    rating: '4,7', reviewCount: '0', sourceCategory: 'Kafe',
  });
  const repeated = makePlace({ name: saved.name, mapsUrl: saved.mapsUrl });
  const newPlace = makePlace({ name: 'Yeni yer', mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Yeni+yer' });
  const vault = { ...start, places: [saved, makePlace({ name: 'Bu sefer aktarılmayan yer' })] };
  const planned = mergeImport(vault, [repeated, repeated, newPlace], []);
  const info = { id: 'coverage-example', source: 'file', title: 'Places.csv', read: 3, observed: planned.observed };
  const recorded = recordImport(vault, { places: planned.places }, info);
  const [entry] = recorded.importHistory;
  assert.deepEqual(entry.coverage, {
    total: 2, incomplete: 1, missing: { link: 1, coordinates: 1, rating: 1, reviews: 1, category: 1 },
  });
  const backup = new File([JSON.stringify({ format: 'placesvault-v1', places: recorded.places, importHistory: [entry] })], 'Backup.json');
  assert.deepEqual((await readFiles([backup])).importHistory[0].coverage, entry.coverage);
  const [rejected] = recordImport(vault, vault, { ...info, source: 'maps', rejected: true }).importHistory;
  assert.equal(rejected.coverage, undefined);
  const [malformed] = mergeImportHistory([{ ...entry, coverage: { ...entry.coverage, incomplete: 0 } }]);
  assert.equal(malformed.coverage, undefined);
});

test('an entry keeps the valid ids of deleted places an import left out', () => {
  const [entry] = recordImport(start, start, { ...first, forgottenIds: ['place-0001', 'place-0001', 'bad id', 7] }).importHistory;
  assert.deepEqual(entry.forgottenIds, ['place-0001']);
  const [plain] = recordImport(start, start, { ...first, id: 'attempt-three', forgottenIds: ['bad id'] }).importHistory;
  assert.equal(Object.hasOwn(plain, 'forgottenIds'), false);
});

test('an import notes the places it shows closed for good or gone from Maps, and only those', () => {
  const place = (name, cid, sourceStatus) => makePlace({ name, mapsUrl: `https://maps.google.com/?cid=${cid}`, sourceStatus });
  const open = place('Open', 1);
  const working = place('Working', 2, 'operational');
  const paused = place('Paused', 3);
  const already = place('Already', 4, 'closed_permanently');
  const fresh = place('Fresh', 5, 'removed');
  const unread = place('Unread', 6);
  const before = { ...start, places: [open, working, paused, already, unread] };
  const after = [{ ...open, sourceStatus: 'closed_permanently' }, { ...working, sourceStatus: 'removed' },
    { ...paused, sourceStatus: 'closed_temporarily' }, already, fresh, { ...unread, sourceStatus: 'closed_permanently' }];
  const observed = new Set([open, working, paused, already, fresh].map(item => item.id));
  // A temporary closure, a place closed before, a new place and one this import did not read are left out.
  const [entry] = recordImport(before, { places: after }, { ...first, observed }).importHistory;
  assert.deepEqual(entry.closedIds, [open.id, working.id]);
  assert.deepEqual(mergeImportHistory([{ ...entry, closedIds: [...entry.closedIds, 'bad id', open.id] }])[0].closedIds, [open.id, working.id]);
  assert.equal(mergeImportHistory([{ ...entry, closedIds: ['bad id'] }])[0].closedIds, undefined);
  assert.equal(recordImport(start, start, first).importHistory[0].closedIds, undefined, 'An import without read places notes none');
});
