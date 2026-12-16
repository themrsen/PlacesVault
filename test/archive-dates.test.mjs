import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { backupContent } from '../src/backup.mjs';
import { categoryEmoji } from '../src/categorize.mjs';
import { mergeDuplicateGroup } from '../src/duplicates.mjs';
import { emptyVault, makePlace, mergeImport, parseJson } from '../src/places.mjs';
import { openVault } from '../src/storage.mjs';
import { archive, csv, map, notice } from './helpers/archive.mjs';
import { setGlobals, until } from './helpers/environment.mjs';

test('add dates are kept only when valid and are stamped once, when a place first enters the archive', () => {
  for (const addedAt of [0, -1, 1.5, '1700000000000', 8.64e15 + 1, null]) {
    assert.equal(Object.hasOwn(makePlace({ name: 'Place', addedAt }), 'addedAt'), false, `Accepted ${addedAt}`);
  }
  assert.equal(makePlace({ name: 'Place', addedAt: 8.64e15 }).addedAt, 8.64e15);
  const legacy = makePlace({ name: 'Legacy', mapsUrl: map(1) });
  const dated = makePlace({ name: 'Dated', mapsUrl: map(2), addedAt: 50 });
  const result = mergeImport({ places: [legacy], categories: [] }, [
    makePlace({ name: 'Legacy again', mapsUrl: map(1) }), dated, makePlace({ name: 'New', mapsUrl: map(3) }),
  ], [], { now: 900 });
  const byName = new Map(result.places.map(place => [place.name, place]));
  assert.equal(Object.hasOwn(byName.get('Legacy'), 'addedAt'), false, 'A matched place must not look newly added');
  assert.equal(byName.get('Dated').addedAt, 50);
  assert.equal(byName.get('New').addedAt, 900);
  const undated = mergeImport(emptyVault(), [makePlace({ name: 'Restored', mapsUrl: map(4) })], [], { now: null });
  assert.equal(Object.hasOwn(undated.places[0], 'addedAt'), false);
  const stamped = mergeImport(emptyVault(), [makePlace({ name: 'Today' })], []);
  assert.ok(Math.abs(stamped.places[0].addedAt - Date.now()) < 5000);
});

test('merging duplicates keeps the earliest known add date', () => {
  const places = [
    makePlace({ name: 'Copy', mapsUrl: map(5), addedAt: 300 }),
    makePlace({ name: 'Copy', mapsUrl: map(5) }),
    makePlace({ name: 'Copy', mapsUrl: map(5), addedAt: 200 }),
  ];
  assert.equal(mergeDuplicateGroup({ places }).addedAt, 200);
  assert.equal(Object.hasOwn(mergeDuplicateGroup({ places: [places[1], makePlace({ name: 'Copy', mapsUrl: map(5) })] }), 'addedAt'), false);
});

test('recent sorting follows add dates, then the stored order, and custom categories show a monogram', async t => {
  const places = [
    makePlace({ name: 'Alpha', addedAt: 100, category: 'Kafeler' }),
    makePlace({ name: 'Bravo', category: 'özel liste' }),
    makePlace({ name: 'Charlie', addedAt: 300 }),
    makePlace({ name: 'Delta' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler', 'özel liste'] } });
  const { $, input, visibleRows } = app;
  input('sort', 'recent');
  assert.deepEqual(visibleRows().map(row => row.querySelector('strong').textContent), ['Charlie', 'Alpha', 'Delta', 'Bravo']);
  assert.equal($('sort').selectedOptions[0].textContent, 'Son eklenenler');
  assert.equal(categoryEmoji('özel liste'), '');
  const navigation = [...$('category-nav').querySelectorAll('.nav-item')];
  assert.equal(navigation.find(item => /özel liste/.test(item.textContent)).querySelector('.monogram').textContent, 'Ö');
  assert.equal(navigation.find(item => /Kafeler/.test(item.textContent)).querySelector('.emoji-mark').textContent, '☕');
  const bravo = visibleRows().find(row => /Bravo/.test(row.textContent));
  assert.equal(bravo.querySelector('.category-label .monogram').textContent, 'Ö');
  visibleRows()[0].querySelector('[data-action="edit-place"]').click();
  assert.match($('source-details').textContent, /Arşive eklendi/);
  app.close('place-dialog');
  visibleRows()[2].querySelector('[data-action="edit-place"]').click();
  assert.doesNotMatch($('source-details').textContent, /Arşive eklendi/);
});

test('Google save dates are kept when valid, keep the earliest save and survive a JSON backup', () => {
  for (const savedAt of [0, -1, 1.5, '1700000000000', 8.64e15 + 1, null]) {
    assert.equal(Object.hasOwn(makePlace({ name: 'Place', savedAt }), 'savedAt'), false, `Accepted ${savedAt}`);
  }
  const later = makePlace({ name: 'Cafe', mapsUrl: map(6), savedAt: 900 });
  const earlier = makePlace({ name: 'Cafe', mapsUrl: map(6), savedAt: 400 });
  const undated = makePlace({ name: 'Cafe', mapsUrl: map(6) });
  assert.equal(mergeImport({ places: [undated], categories: [] }, [later], []).places[0].savedAt, 900, 'A re-import dates an undated place');
  assert.equal(mergeImport({ places: [later], categories: [] }, [earlier], []).places[0].savedAt, 400);
  assert.equal(mergeImport({ places: [earlier], categories: [] }, [later], []).places[0].savedAt, 400);
  assert.equal(mergeImport({ places: [earlier], categories: [] }, [undated], []).places[0].savedAt, 400);
  assert.equal(mergeDuplicateGroup({ places: [undated, later, earlier] }).savedAt, 400);
  const [restored] = parseJson(backupContent({ places: [earlier], categories: [] }, 1000), 'Backup.json').places;
  assert.equal(restored.savedAt, 400);
});

test('oldest saves sort first, places without a save date go last, and the date shows in the details', async t => {
  const places = [
    makePlace({ name: 'Delta' }),
    makePlace({ name: 'Charlie', savedAt: Date.UTC(2024, 5, 1) }),
    makePlace({ name: 'Alpha' }),
    makePlace({ name: 'Bravo', savedAt: Date.UTC(2021, 0, 15) }),
  ];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, input, visibleRows } = app;
  input('sort', 'saved');
  assert.deepEqual(visibleRows().map(row => row.querySelector('strong').textContent), ['Bravo', 'Charlie', 'Alpha', 'Delta']);
  assert.equal($('sort').selectedOptions[0].textContent, 'En eski kaydedilenler');
  assert.match(app.window.location.hash, /sirala=saved/);
  visibleRows()[0].querySelector('[data-action="edit-place"]').click();
  assert.match($('source-details').textContent, /Google’a kaydedildi.*2021/);
  app.close('place-dialog');
  visibleRows()[2].querySelector('[data-action="edit-place"]').click();
  assert.doesNotMatch($('source-details').textContent, /Google’a kaydedildi/);
});

test('rows without a Google Maps link are reported as skipped outside Maps rather than as failures', async t => {
  const app = await archive(t);
  const { $, upload } = app;
  upload([csv('Title,URL\nPage,https://example.org/a\nOther page,https://example.org/b', 'Bookmarks.csv')]);
  await until(() => /2 kayıt Google Haritalar bağlantısı içermediği için atlandı/.test($('import-feedback').textContent),
    'A list without Maps rows did not explain why nothing was added');
  app.close('import-dialog');
  upload([csv(`Title,URL\nPark,${map(8)}\nPage,https://example.org/page`, 'Mixed.csv')]);
  await until(() => /1 yeni yer eklendi, 1 Haritalar dışı kayıt atlandı/.test(notice(app)), 'A mixed list did not report non-Maps rows');
  app.action('open-history');
  assert.doesNotMatch($('history-list').textContent, /Tamamlandı/, 'A finished import needs no status word');
  assert.match($('history-list').textContent, /Haritalar dışı kayıt1/);
});

test('stored history written by an older version is normalized when the archive is read', async t => {
  setGlobals(t, { indexedDB: new IDBFactory() });
  const storage = await openVault();
  t.after(() => storage.close());
  const vault = await storage.update(() => ({
    places: [], categories: [],
    importHistory: [{ id: 'older-entry-1', source: 'file', date: 5, title: 'Old file' }, { id: 'x', source: 'unknown' }],
  }));
  assert.equal(vault.importHistory.length, 1);
  assert.deepEqual(vault.importHistory[0].lists, []);
  assert.equal(vault.importHistory[0].read, 0);
  assert.equal((await storage.read()).importHistory[0].title, 'Old file');
});
