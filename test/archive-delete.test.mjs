import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBDatabase } from 'fake-indexeddb';
import { makePlace } from '../src/places.mjs';
import { archive, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';
import { zipFile } from './helpers/zip.mjs';

const message = app => app.$('notice').querySelector('p')?.textContent;
const names = app => app.visibleRows().map(row => row.querySelector('strong').textContent);
const row = (app, name) => app.visibleRows().find(item => item.querySelector('strong').textContent === name);
const select = (app, ...labels) => {
  for (const label of labels) {
    const box = row(app, label).querySelector('[data-select-place]');
    box.checked = true;
    app.fire(box, 'change');
  }
};
const synthetic = (app, action) => {
  const button = app.document.createElement('button');
  button.dataset.action = action;
  app.document.body.append(button);
  button.click();
  button.remove();
};
const failNextWrite = t => {
  const transaction = IDBDatabase.prototype.transaction;
  t.mock.method(IDBDatabase.prototype, 'transaction', function (store, mode) {
    if (mode === 'readwrite') {
      IDBDatabase.prototype.transaction = transaction;
      throw new Error('Disk full');
    }
    return transaction.call(this, store, mode);
  });
};

test('after a delete the keyboard stays in the list, or moves to undo when several places went', async t => {
  const places = ['Alpha', 'Beta', 'Gamma', 'Delta'].map((name, index) => makePlace({ name, mapsUrl: map(index + 1), lists: [index < 3 ? 'Trip' : 'Solo'] }));
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, document } = app;
  const remove = name => {
    const button = row(app, name).querySelector('[data-action="delete-row"]');
    button.focus();
    button.click();
  };
  const focusedRow = () => document.activeElement.closest('tr')?.querySelector('strong').textContent;

  // The row that moves up takes the focus; after the last row, the one above it does.
  remove('Beta');
  await until(() => names(app).length === 3 && focusedRow() === 'Delta', 'Focus did not move to the next row');
  assert.ok(document.activeElement.matches('.row-delete'));
  remove('Gamma');
  await until(() => names(app).length === 2 && focusedRow() === 'Delta', 'Focus did not move to the row above');

  // Deleting the only match of a search leaves the focus in the search box.
  app.input('search', 'delta', 'input');
  remove('Delta');
  await until(() => document.activeElement === $('search'), 'Focus did not move to the search box');

  // Several at once: the selection bar is gone, so the notice's undo takes the focus.
  app.input('search', '', 'input');
  select(app, 'Alpha');
  const bulk = document.querySelector('[data-action="bulk-delete"]');
  bulk.focus();
  bulk.click();
  await until(() => document.activeElement.dataset.action === 'undo-delete', 'Focus did not move to undo');
  assert.deepEqual(names(app), []);
});

test('a row, a selection or a category page removes places, and undo brings them back', async t => {
  const places = [
    makePlace({ name: 'Luna', mapsUrl: map(1), category: 'Kafeler' }),
    makePlace({ name: 'Sol', mapsUrl: map(2), category: 'Kafeler' }),
    makePlace({ name: 'Garden', mapsUrl: map(3) }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, document, action, answer } = app;
  const stored = async () => app.storage.read();

  row(app, 'Garden').querySelector('[data-action="delete-row"]').click();
  await until(() => message(app) === 'Yer silindi. Listeyi yeniden aktarınca geri gelmez.', 'A row was not deleted');
  assert.deepEqual(names(app), ['Luna', 'Sol']);
  assert.deepEqual((await stored()).deleted.map(place => place.name), ['Garden']);
  action('undo-delete');
  await until(() => message(app) === 'Yer arşive geri eklendi.', 'The row was not restored');
  assert.deepEqual((await stored()).deleted, []);

  assert.equal($('bulk-uncategorize').hidden, true);
  select(app, 'Luna', 'Garden');
  action('bulk-delete');
  await answer(false);
  assert.deepEqual(names(app), ['Garden', 'Luna', 'Sol']);
  action('bulk-delete');
  assert.match($('confirm-title').textContent, /2 yer silinsin mi/);
  await answer(true);
  await until(() => message(app) === '2 yer silindi. Listeleri yeniden aktarınca geri gelmezler.', 'The selection was not deleted');
  assert.deepEqual(names(app), ['Sol']);
  assert.equal($('bulk-bar').hidden, true);
  action('undo-delete');
  await until(() => message(app) === '2 yer arşive geri eklendi.', 'The selection was not restored');

  document.querySelector('#category-nav [data-name="Kafeler"]').click();
  select(app, 'Luna');
  assert.equal($('bulk-uncategorize').hidden, false);
  action('bulk-uncategorize');
  await until(() => /1 yer Kafeler kategorisinden çıkarıldı/.test(message(app)), 'The place stayed in the category');
  assert.deepEqual(names(app), ['Sol']);
  const luna = (await stored()).places.find(place => place.name === 'Luna');
  assert.deepEqual([luna.category, luna.categorySuggestionDismissed], ['', true]);

  // Removing from a category needs a category page and a selection, and waits for a running change.
  synthetic(app, 'bulk-uncategorize');
  select(app, 'Sol');
  row(app, 'Sol').querySelector('[data-action="delete-row"]').click();
  synthetic(app, 'bulk-uncategorize');
  row(app, 'Sol').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted');
  assert.deepEqual(names(app), []);
  action('undo-delete');
  await until(() => /geri eklendi/.test(message(app)), 'The place was not restored');
  action('home');
  select(app, 'Sol');
  synthetic(app, 'bulk-uncategorize');
  assert.equal((await stored()).places.find(place => place.name === 'Sol').category, 'Kafeler');

  failNextWrite(t);
  row(app, 'Sol').querySelector('[data-action="delete-row"]').click();
  await until(() => message(app) === 'Yer silinemedi.', 'A failed delete was not reported');
  assert.match(notice(app), /Disk full/);
  assert.deepEqual(names(app), ['Garden', 'Luna', 'Sol']);
});

test('an import leaves deleted places out and can bring them back', async t => {
  const places = [makePlace({ name: 'Luna', mapsUrl: map(1), note: 'Sabah' }), makePlace({ name: 'Garden', mapsUrl: map(3) })];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action, upload } = app;
  row(app, 'Luna').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted');
  upload([csv(`Name,Google Maps URL\nLuna Café,${map(1)}\nPier,${map(4)}`)]);
  await until(() => /1 yer daha önce sildiğin için eklenmedi/.test(message(app)), 'The left-out place was not reported');
  assert.deepEqual(names(app), ['Garden', 'Pier']);
  action('open-history');
  assert.match($('history-list').textContent, /Silindiği için eklenmeyen1/);
  const bring = $('history-list').querySelector('[data-action="restore-forgotten"]');
  assert.equal(bring.textContent, 'Silinen 1 yeri geri getir');
  bring.click();
  await until(() => message(app) === '1 yer geri getirildi.', 'The left-out place did not come back');
  assert.equal($('history-list').querySelector('[data-action="restore-forgotten"]'), null);
  app.close('history-dialog');
  assert.deepEqual(names(app), ['Garden', 'Luna', 'Pier']);
  assert.equal((await app.storage.read()).places.find(place => place.name === 'Luna').note, 'Sabah');

  row(app, 'Luna').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted again');
  upload([csv(`Name,Google Maps URL\nLuna,${map(1)}`)]);
  await until(() => $('notice').querySelector('[data-action="restore-forgotten"]'), 'The notice did not offer to bring the place back');
  const restore = $('notice').querySelector('[data-action="restore-forgotten"]');
  const id = restore.dataset.id;
  restore.click();
  await until(() => message(app) === '1 yer geri getirildi.', 'The notice did not bring the place back');
  // An old button for places that are already back changes nothing.
  const again = app.document.createElement('button');
  again.dataset.action = 'restore-forgotten';
  again.dataset.id = id;
  app.document.body.append(again);
  again.click();
  await until(() => message(app) === 'Bu yerler zaten arşivinde.', 'A repeated restore was not explained');
  again.dataset.id = 'unknown-entry';
  again.click();
  assert.equal(message(app), 'Bu yerler zaten arşivinde.');

  row(app, 'Luna').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted a third time');
  upload([csv(`Name,Google Maps URL\nLuna,${map(1)}`)]);
  await until(() => $('notice').querySelector('[data-action="restore-forgotten"]'), 'The third import did not offer a restore');
  failNextWrite(t);
  $('notice').querySelector('[data-action="restore-forgotten"]').click();
  await until(() => message(app) === 'Yerler geri getirilemedi.', 'A failed restore was not reported');
});

test('adding a deleted place by hand keeps it and forgets the deletion', async t => {
  const app = await archive(t, { vault: { places: [makePlace({ name: 'Luna', mapsUrl: map(1) })], categories: [] } });
  const { $, action, submit } = app;
  row(app, 'Luna').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted');
  action('import');
  action('add-place', $('import-dialog'));
  $('place-form').elements.namedItem('name').value = 'Luna';
  $('place-form').elements.namedItem('mapsUrl').value = map(1);
  submit('place-form');
  await until(() => message(app) === 'Yer arşive eklendi.', 'The place was not added by hand');
  assert.deepEqual((await app.storage.read()).deleted, []);
});

test('a Takeout preview counts deleted places it will leave out and offers them back afterwards', async t => {
  const app = await archive(t, { vault: { places: [makePlace({ name: 'Luna', mapsUrl: map(1) })], categories: [] } });
  const { $, action, upload } = app;
  row(app, 'Luna').querySelector('[data-action="delete-row"]').click();
  await until(() => /Yer silindi/.test(message(app)), 'The place was not deleted');
  upload([zipFile([['Takeout/Saved/Weekend.csv', `Title,URL,Note,Tags,Comment\nLuna,${map(1)},,,\nPier,${map(4)},,,`]])], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  assert.match($('takeout-caption').textContent, /1 silinmiş yer eklenmeyecek/);
  action('apply-takeout');
  await until(() => /1 yer daha önce sildiğin için eklenmedi/.test(message(app)), 'The Takeout receipt did not mention the deleted place');
  assert.ok($('notice').querySelector('[data-action="restore-forgotten"]'));
  assert.deepEqual(names(app), ['Pier']);
});
