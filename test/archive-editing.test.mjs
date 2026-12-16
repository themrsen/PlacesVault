import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBDatabase } from 'fake-indexeddb';
import { makePlace } from '../src/places.mjs';
import { archive, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const message = app => app.$('notice').querySelector('p')?.textContent;
const synthetic = (app, action, id) => {
  const button = app.document.createElement('button');
  button.type = 'button';
  button.dataset.action = action;
  if (id) button.dataset.id = id;
  app.document.body.append(button);
  button.click();
  button.remove();
};
const failNextWrite = t => {
  const transaction = IDBDatabase.prototype.transaction;
  t.mock.method(IDBDatabase.prototype, 'transaction', function (store, mode) {
    if (mode === 'readwrite') {
      IDBDatabase.prototype.transaction = transaction;
      throw new Error('');
    }
    return transaction.call(this, store, mode);
  });
};

test('place dialogs guard missing records, unsaved changes and writes that are still running', async t => {
  const park = makePlace({ name: 'Park', lists: ['Weekend'], latitude: 40, longitude: -3, sourceNotes: [{ text: 'Loose note' }] });
  const linkless = makePlace({ name: 'Garden' });
  const app = await archive(t, { vault: { places: [park, linkless], categories: ['Outdoors'] } });
  const { $, document, action, submit, fire, close, answer } = app;
  const field = name => $('place-form').elements.namedItem(name);
  const edit = place => document.querySelector(`[data-action="edit-place"][data-id="${place.id}"]`).click();

  submit('place-form');
  assert.equal($('place-dialog').open, false);
  synthetic(app, 'edit-place', 'missing-place');
  assert.equal($('place-dialog').open, false);

  edit(park);
  assert.match($('source-details').textContent, /Kaynak notları\s*Loose note/);
  const paste = new app.window.Event('paste', { cancelable: true });
  Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'plain words' } });
  field('rating').dispatchEvent(paste);
  assert.equal(paste.defaultPrevented, false);
  field('name').value = 'Renamed park';
  action('place-nearby');
  assert.equal($('confirm-title').textContent, 'Değişiklikler kaydedilmedi');
  await answer(false);
  assert.equal($('place-dialog').open, true);
  assert.equal($('view-title').textContent, 'Tüm yerler');
  close('place-dialog');
  await answer(false);
  assert.equal($('place-dialog').open, true);
  close('place-dialog');
  await answer(true);
  assert.equal($('place-dialog').open, false);

  edit(linkless);
  action('place-nearby');
  assert.equal($('place-dialog').open, true);
  field('note').value = 'Slow write';
  submit('place-form');
  submit('place-form');
  close('place-dialog');
  action('add-place');
  assert.equal($('place-form').elements.namedItem('note').value, 'Slow write');
  document.activeElement.blur();
  await until(() => !$('place-dialog').open, 'The edit did not save');
  assert.equal(document.activeElement, $('view-title'));
  assert.equal((await app.storage.read()).places.find(place => place.id === linkless.id).note, 'Slow write');

  document.querySelector('[data-view="category"][data-name="Outdoors"]').click();
  action('add-place');
  assert.equal(field('category').value, 'Outdoors');
  field('name').value = 'Pond';
  field('mapsUrl').value = map(5);
  submit('place-form');
  await until(() => message(app) === 'Yer arşive eklendi.', 'A linked place was not added next to an unlinked one');

  action('dismiss');
  assert.equal($('notice').hidden, true);
  fire($('places-body'), 'change');
  $('select-all').checked = false;
  fire($('select-all'), 'change');
  assert.equal($('bulk-bar').hidden, true);
});

test('place edits report records changed in another tab and empty storage errors', async t => {
  const cafe = makePlace({ name: 'Cafe', category: 'Coffee', mapsUrl: map(1) });
  const bakery = makePlace({ name: 'Bakery', mapsUrl: map(2) });
  const app = await archive(t, { vault: { places: [cafe, bakery], categories: ['Coffee'] } });
  const { $, document, action, submit, close, answer } = app;
  const field = name => $('place-form').elements.namedItem(name);
  const edit = place => document.querySelector(`[data-action="edit-place"][data-id="${place.id}"]`).click();
  const remove = id => app.storage.update(vault => ({ places: vault.places.filter(place => place.id !== id) }));

  edit(bakery);
  field('category').value = 'Sweets';
  submit('place-form');
  await until(() => message(app) === 'Yer kaydedildi.', 'The category change was not saved');
  const sweets = (await app.storage.read()).places.find(place => place.id === bakery.id);
  assert.equal(sweets.category, 'Sweets');

  edit(bakery);
  field('note').value = 'Fresh bread';
  failNextWrite(t);
  submit('place-form');
  await until(() => $('place-error').textContent === 'Değişiklik arşive kaydedilemedi.', 'An empty storage error was not explained');
  close('place-dialog');
  await answer(true);
  assert.equal($('place-dialog').open, false);

  edit(bakery);
  await remove(bakery.id);
  action('delete-place');
  await until(() => /başka bir sekmede silindi/.test($('place-error').textContent), 'A missing deletion target was not reported');
  field('note').value = 'Still here';
  submit('place-form');
  assert.equal($('place-error').hidden, true);
  await until(() => !$('place-error').hidden && /başka bir sekmede silindi/.test($('place-error').textContent), 'A missing edit target was not reported');
  field('note').value = '';
  close('place-dialog');

  synthetic(app, 'undo-delete');
  await app.flush();
  edit(cafe);
  action('delete-place');
  await until(() => message(app) === 'Yer silindi. Listeyi yeniden aktarınca geri gelmez.', 'The category place was not deleted');
  await app.storage.update(vault => ({ categories: vault.categories.filter(name => name !== 'Coffee') }));
  action('undo-delete');
  await until(() => message(app) === 'Yer arşive geri eklendi.', 'The place without its category was not restored');
  const restored = (await app.storage.read()).places.find(place => place.id === cafe.id);
  assert.equal(restored.category, '');

  await app.flush();
  edit(cafe);
  action('delete-place');
  await until(() => message(app) === 'Yer silindi. Listeyi yeniden aktarınca geri gelmez.', 'The restored place was not deleted');
  await app.storage.update(vault => ({ places: [...vault.places, restored] }));
  action('undo-delete');
  await until(() => message(app) === 'Yer arşive geri eklendi.', 'Undo did not accept a place restored elsewhere');
  assert.equal((await app.storage.read()).places.filter(place => place.id === cafe.id).length, 1);

  await app.flush();
  action('demo');
  document.querySelector('[data-action="edit-place"]').click();
  field('note').value = 'Demo note';
  submit('place-form');
  await until(() => message(app) === 'Yer kaydedildi.', 'A demo edit was not kept in memory');
  assert.equal((await app.storage.read()).places.some(place => place.note === 'Demo note'), false);
});

test('category dialogs cover renames, conflicts, bulk labels and refused deletion', async t => {
  const places = [
    makePlace({ name: 'Museum', category: 'Culture' }),
    makePlace({ name: 'Gallery', category: 'Culture', categoryNew: true }),
    makePlace({ name: 'Lake', category: 'Nature' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Culture', 'Nature'] } });
  const { $, document, action, submit, close, answer } = app;
  const category = () => $('category-form').elements.namedItem('category');
  const view = label => document.querySelector(`[data-view="category"][data-name="${label}"]`).click();

  action('mark-category-seen');
  view('Nature');
  action('mark-category-seen');
  view('Culture');
  failNextWrite(t);
  action('mark-category-seen');
  await until(() => message(app) === 'Görüldü bilgisi kaydedilemedi.', 'An empty mark-as-seen error was not explained');

  action('edit-category');
  category().value = 'culture';
  submit('category-form');
  await until(() => $('view-title').textContent === 'culture', 'A case-only rename was refused');
  const renamed = await app.storage.read();
  assert.deepEqual(renamed.categories, ['culture', 'Nature']);
  assert.deepEqual(renamed.places.map(place => place.category), ['culture', 'culture', 'Nature']);

  action('edit-category');
  await app.storage.update(vault => ({ categories: vault.categories.filter(name => name !== 'culture') }));
  category().value = 'Arts';
  submit('category-form');
  await until(() => /başka bir sekmede değiştirildi/.test($('category-error').textContent), 'A category removed elsewhere was renamed');
  category().value = 'culture';
  close('category-dialog');
  await app.flush();

  action('home');
  for (const place of places.slice(0, 2)) document.querySelector(`[data-select-place="${place.id}"]`).click();
  action('bulk-category');
  category().value = 'Trips';
  submit('category-form');
  await until(() => message(app) === 'Seçili yerler Trips kategorisine eklendi.', 'A new bulk label was not created');
  assert.ok((await app.storage.read()).categories.includes('Trips'));
  document.querySelector(`[data-select-place="${places[2].id}"]`).click();
  action('bulk-category');
  submit('category-form');
  await until(() => message(app) === 'Seçili yerlerin kategorisi kaldırıldı.', 'An empty bulk label did not clear categories');
  assert.equal((await app.storage.read()).places.find(place => place.id === places[2].id).category, '');

  view('Trips');
  action('edit-category');
  action('delete-category');
  assert.match($('confirm-message').textContent, /Trips kategorisi silinir/);
  action('delete-category');
  await answer(false);
  assert.ok((await app.storage.read()).categories.includes('Trips'));
});

test('category previews handle empty results, empty names, stale drafts and places categorized elsewhere', async t => {
  await t.test('nothing to suggest', async t => {
    const app = await archive(t, { vault: { places: [makePlace({ name: 'Museum', category: 'Culture' })], categories: ['Culture'] } });
    const { $, action } = app;
    synthetic(app, 'apply-suggestions');
    // Nothing leads here in the interface while nothing can be proposed; the preview still says so if opened.
    $('suggest-categories').click();
    assert.equal($('suggestions-caption').textContent, 'Şu an önerilecek bir kategori yok.');
    assert.equal($('suggestions-close').textContent, 'Kapat');
    assert.equal($('suggestions-save').hidden, true);
  });
  await t.test('stale and empty selections', async t => {
    const cafe = makePlace({ name: 'Cafe Luna', sourceCategory: 'Food' });
    const bar = makePlace({ name: 'Bar X', sourceCategory: 'Cafe' });
    const plain = makePlace({ name: 'Plain Thing' });
    const app = await archive(t, { vault: { places: [cafe, bar, plain], categories: [] } });
    const { $, action, fire } = app;
    app.document.querySelector('[data-view="uncategorized"]').click();
    assert.equal($('categorize-bar-text').textContent, '2 yer için kategori önerisi hazır.');
    action('suggest-categories');
    action('suggest-categories');
    assert.match($('suggestions-caption').textContent, /^Kategorisiz 3 yerin 2 tanesi için öneri bulundu\./);
    // The guess for the same category follows the ticked row's name and cannot be renamed on its own.
    assert.match($('unsure-list').textContent, /Cafe LunaFood/);
    assert.equal($('unsure-list').querySelector('[data-plan-name]'), null);
    const name = $('suggestions-list').querySelector('[data-plan-name]');
    name.value = 'Kahve';
    fire(name, 'input');
    assert.equal($('unsure-list').querySelector('[data-name-for]').textContent, 'Kahve');
    name.value = ' ';
    fire(name, 'input');
    assert.equal($('unsure-list').querySelector('[data-name-for]').textContent, '…');
    action('apply-suggestions', $('suggestions-dialog'));
    assert.equal($('suggestions-error').textContent, 'Kategori adı boş kalamaz.');
    assert.equal(app.document.activeElement, name);
    name.value = 'Kafeler';
    fire(name, 'input');
    assert.equal($('suggestions-error').hidden, true);
    const group = $('suggestions-list').querySelector('[data-group-check]');
    group.checked = false;
    fire(group, 'input');
    assert.equal($('suggestions-save').disabled, true);
    assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla');
    action('apply-suggestions', $('suggestions-dialog'));
    assert.equal($('suggestions-dialog').open, true);
    group.checked = true;
    fire(group, 'input');
    assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla (1)');
    await app.storage.update(vault => ({ places: vault.places.map(place => place.id === bar.id ? { ...place, category: 'Bars' } : place) }));
    action('apply-suggestions', $('suggestions-dialog'));
    await until(() => message(app) === 'Seçtiğin yerler bu arada kategorilendiği için bir şey değişmedi.', 'A suggestion for a categorized place was applied');
  });
});

test('quick add links ignore malformed tokens and navigation that happens while the draft loads', async t => {
  for (const [label, hash, move] of [['malformed token', 'bad-token', false], ['moved during read', '10000000-0000-0000-0000-000000000002', true]]) {
    await t.test(label, async t => {
      let reads = 0;
      const url = `chrome-extension://fixture/extension/archive.html#yer-ekle=${hash}`;
      const app = await archive(t, { url, chrome: { storage: { session: {
        get: async name => {
          reads += 1;
          if (move) location.hash = '#elsewhere';
          return { [name]: { name: 'From Google', mapsUrl: map(9), expires: Date.now() + 60000 } };
        },
        remove: async () => {},
      } } } });
      await new Promise(resolve => setTimeout(resolve, 25));
      assert.equal(reads, move ? 1 : 0);
      assert.equal(app.$('place-dialog').open, false);
      assert.equal(app.$('notice').hidden, true);
    });
  }
});

test('page plumbing handles many unreadable files, overlapping refreshes, drops and missing messaging', async t => {
  await t.test('file details are capped', async t => {
    const app = await archive(t);
    app.upload(Array.from({ length: 13 }, (_, index) => csv('not a place', `Unknown-${index}.txt`)));
    await until(() => /1 dosya daha atlandı\./.test(app.$('import-feedback').textContent), 'Long file lists were not capped');
  });
  await t.test('only the latest refresh is shown', async t => {
    const app = await archive(t, { vault: { places: [makePlace({ name: 'Park' })], categories: [] } });
    await app.storage.update(vault => ({ places: [...vault.places, makePlace({ name: 'Lake' })] }));
    app.announce();
    await app.flush();
    assert.equal(app.visibleRows().length, 2);
  });
  await t.test('drop clears highlighted areas', async t => {
    const app = await archive(t, { broadcast: false });
    const { $, window } = app;
    const drag = (target, type, files) => {
      const event = new window.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files } });
      target.dispatchEvent(event);
    };
    const file = csv('Name,Rating\nGarden,4.7');
    drag($('welcome-drop'), 'dragover', [file]);
    assert.ok($('welcome-drop').classList.contains('drop-active'));
    drag(window, 'drop', [file]);
    assert.ok(!$('welcome-drop').classList.contains('drop-active'));
    await until(() => $('view-caption').textContent === '1 yer', 'The dropped file was not imported without messaging');
    assert.equal(notice(app).includes('sayfayı yenile'), false);
  });
});

test('a section opened by hand in a dialog is scrolled into view, and dialogs open again at their top', async t => {
  const places = [makePlace({ name: 'First', mapsUrl: map(1) }), makePlace({ name: 'Second', mapsUrl: map(2) })];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, document, close } = app;
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const area = $('place-form').querySelector('.dialog-body');
  const metrics = $('place-metrics');
  // jsdom lays nothing out, so the boxes are given: the opened section runs 100px below the scrolling area.
  const boxes = new Map([[area, { top: 100, bottom: 600 }], [metrics, { top: 400, bottom: 700 }]]);
  for (const element of boxes.keys()) element.getBoundingClientRect = () => boxes.get(element);
  document.querySelector(`[data-action="edit-place"][data-id="${places[0].id}"]`).click();
  await tick();
  assert.equal(area.scrollTop, 0, 'Sections the page opens itself are left alone');
  metrics.querySelector('summary').click();
  await tick();
  assert.equal(metrics.open, true);
  assert.equal(area.scrollTop, 112, 'The section is brought up to show its end');
  metrics.querySelector('summary').click();
  await tick();
  assert.equal(metrics.open, false);
  assert.equal(area.scrollTop, 112, 'Closing a section does not scroll');
  // A tall section keeps its heading in sight.
  boxes.set(metrics, { top: 150, bottom: 900 });
  metrics.querySelector('summary').click();
  await tick();
  assert.equal(area.scrollTop, 154);
  // A section that already fits is not moved.
  $('place-details').getBoundingClientRect = () => ({ top: 200, bottom: 500 });
  $('place-details').querySelector('summary').click();
  await tick();
  assert.equal(area.scrollTop, 154);
  close('place-dialog');
  await tick();
  assert.equal($('place-dialog').open, false);
  assert.equal(area.scrollTop, 0, 'The dialog opens again at its top');
});
