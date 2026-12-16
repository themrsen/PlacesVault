import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { until } from './helpers/environment.mjs';
import { archive, changeStorageVersion, notice } from './helpers/archive.mjs';

const key = (app, element, name) => {
  const event = new app.window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
};
const options = app => [...app.$('category-list').querySelectorAll('[role="option"]')].map(row => row.textContent);
const selected = (app, list = 'category-list') => app.$(list).querySelector('[aria-selected="true"]')?.textContent;

test('the category picker lists the categories, narrows as you type, creates new ones with an icon and clears', async t => {
  const places = [
    makePlace({ name: 'Museum', category: 'Kültür' }),
    makePlace({ name: 'Bakery' }),
    makePlace({ name: 'Lake' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kültür', 'Doğa'] } });
  const { $, document, action, fire, submit } = app;
  const field = $('category-name');
  for (const place of places.slice(1)) document.querySelector(`[data-select-place="${place.id}"]`).click();
  action('bulk-category');
  // Opening the dialog focuses the field, and the field shows every category with how many places it holds.
  assert.equal($('category-title').textContent, '2 yere kategori ata');
  assert.equal(document.activeElement, field);
  assert.equal(field.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(options(app), ['🌳Doğa0 yer', 'KKültür1 yer', 'Kategorisiz bırak']);
  assert.deepEqual([$('category-save').textContent, $('category-save').disabled], ['Kategori ata', true], 'An empty field waits for a choice');
  assert.equal($('category-emoji-field').hidden, true);
  assert.equal($('bulk-hint').textContent, 'Seçtiğin kategori bu yerlerin şu anki kategorisinin yerine geçer.');

  // The arrows move through the rows and wrap; Escape closes the list before it closes the dialog.
  key(app, field, 'ArrowUp');
  assert.equal(selected(app), 'Kategorisiz bırak');
  key(app, field, 'ArrowDown');
  assert.equal(selected(app), '🌳Doğa0 yer');
  assert.equal(key(app, field, 'Escape').defaultPrevented, true);
  assert.equal($('category-list').hidden, true);
  assert.equal(key(app, field, 'Escape').defaultPrevented, false, 'A closed list leaves Escape to the dialog');
  assert.equal(key(app, field, 'Enter').defaultPrevented, false, 'Enter with the list closed submits the form');
  key(app, field, 'ArrowDown');
  assert.equal($('category-list').hidden, false, 'An arrow key opens the list again');
  key(app, field, 'Tab');
  fire(field, 'blur');
  assert.equal($('category-list').hidden, true);
  field.click();
  assert.equal($('category-list').hidden, false, 'A click opens a closed list');
  field.click();

  // Picking the clear row is the explicit way to remove the category.
  key(app, field, 'ArrowUp');
  key(app, field, 'Enter');
  assert.deepEqual([field.value, $('category-save').textContent, $('category-save').disabled], ['', 'Kategoriyi kaldır', false]);
  assert.equal($('category-list').hidden, true, 'A pick closes the list');

  // A new name offers to create it, shows the icons, and the button says it will create.
  field.value = 'kahvaltı';
  fire(field, 'input');
  assert.deepEqual(options(app), ['“kahvaltı” kategorisini oluştur', 'Kategorisiz bırak']);
  assert.equal($('category-save').textContent, 'Oluştur ve ata');
  assert.equal($('category-emoji-field').hidden, false);
  assert.equal($('category-auto-icon').textContent, '🍳 Otomatik');
  field.value = 'kül';
  fire(field, 'input');
  assert.deepEqual(options(app), ['“kül” kategorisini oluştur', 'KKültür1 yer', 'Kategorisiz bırak']);
  // A click on a row picks it, and the mouse never takes the focus from the field.
  const row = $('category-list').querySelectorAll('[role="option"]')[1];
  assert.equal(fire(row, 'mousedown'), false);
  fire($('category-list'), 'click');
  assert.equal(field.value, 'kül', 'A click between rows picks nothing');
  row.querySelector('.multi-name').click();
  assert.deepEqual([field.value, $('category-save').textContent, $('category-emoji-field').hidden], ['Kültür', 'Kategori ata', true]);

  field.value = 'Kahvaltı';
  fire(field, 'input');
  $('category-emojis').querySelector('input[value="🥐"]').click();
  submit('category-form');
  await until(() => notice(app) === 'Seçili yerler Kahvaltı kategorisine eklendi.', 'A new category was not created from the picker');
  const saved = await app.storage.read();
  assert.deepEqual(saved.categoryIcons, { kahvalti: '🥐' });
  assert.deepEqual(saved.places.map(place => place.category), ['Kültür', 'Kahvaltı', 'Kahvaltı']);
  const nav = document.querySelector('[data-view="category"][data-name="Kahvaltı"]');
  assert.equal(nav.querySelector('.emoji-mark').textContent, '🥐', 'The chosen icon is used everywhere the category shows');
});

test('a row’s category opens the picker for that place, and a place that vanished opens nothing', async t => {
  const places = [makePlace({ name: 'Museum', category: 'Kültür' }), makePlace({ name: 'Bakery' })];
  const app = await archive(t, { vault: { places, categories: ['Kültür'] } });
  const { $, document, fire, submit, answer } = app;
  const pick = id => document.querySelector(`[data-action="row-category"][data-id="${id}"]`);
  assert.equal(pick(places[1].id).getAttribute('aria-label'), 'Bakery için kategori seç');
  assert.equal(pick(places[0].id).getAttribute('aria-label'), 'Museum · Kategori: Kültür. Değiştir');
  pick(places[0].id).click();
  assert.deepEqual([$('category-title').textContent, $('category-name').value], ['Museum', 'Kültür']);
  assert.equal($('bulk-hint').textContent, 'Seçtiğin kategori bu yerin şu anki kategorisinin yerine geçer.');
  // Leaving the dialog after changing the choice asks first.
  $('category-name').value = '';
  fire($('category-name'), 'input');
  app.close('category-dialog');
  await answer(true);
  assert.equal($('category-dialog').open, false);

  pick(places[1].id).click();
  $('category-name').value = 'Kültür';
  fire($('category-name'), 'input');
  submit('category-form');
  await until(() => notice(app) === 'Yer Kültür kategorisine eklendi.', 'A row category was not saved');
  assert.equal((await app.storage.read()).places[1].category, 'Kültür');

  pick(places[1].id).click();
  $('category-name').value = '';
  submit('category-form');
  await until(() => notice(app) === 'Yerin kategorisi kaldırıldı.', 'A row category was not removed');

  // A row drawn before the place was deleted elsewhere still carries its id.
  const stale = document.createElement('button');
  stale.dataset.action = 'row-category';
  stale.dataset.id = 'deleted-elsewhere';
  document.body.append(stale);
  stale.click();
  assert.equal($('category-dialog').open, false, 'A place deleted in another tab has no category to pick');
});

test('a category keeps its icon through a rename, takes a new one, and an icon set elsewhere stays selectable', async t => {
  const places = [makePlace({ name: 'Museum', category: 'Kültür' })];
  const app = await archive(t, { vault: { places, categories: ['Kültür', 'Boş'], categoryIcons: { kultur: '🦄' } } });
  const { $, document, action, fire, submit, answer } = app;
  document.querySelector('[data-view="category"][data-name="Kültür"]').click();
  assert.equal($('view-mark').textContent, '🦄');
  action('edit-category');
  const unicorn = $('category-emojis').querySelector('input[value="🦄"]');
  assert.equal(unicorn.checked, true, 'An icon outside the usual set is still shown and chosen');
  assert.equal($('category-emoji-field').hidden, false);
  // Choosing another icon is a change worth asking about.
  $('category-emojis').querySelector('input[value="🎭"]').click();
  app.close('category-dialog');
  await answer(false);
  $('category-name').value = 'Sanat';
  fire($('category-name'), 'input');
  submit('category-form');
  await until(() => $('view-title').textContent.includes('Sanat'), 'The category was not renamed');
  assert.deepEqual((await app.storage.read()).categoryIcons, { sanat: '🎭' });

  action('edit-category');
  $('category-emojis').querySelector('input[value=""]').click();
  submit('category-form');
  await until(async () => !Object.keys((await app.storage.read()).categoryIcons).length, 'Otomatik did not drop the chosen icon');

  action('add-category');
  assert.deepEqual([$('category-title').textContent, $('category-save').textContent], ['Kategori ekle', 'Kategori ekle']);
  assert.equal($('category-name').getAttribute('role'), null, 'Naming a category is a plain field');
  key(app, $('category-name'), 'ArrowDown');
  assert.equal($('category-list').hidden, true);
  $('category-name').value = 'Plajlar';
  fire($('category-name'), 'input');
  $('category-emojis').querySelector('input[value="🏖️"]').click();
  submit('category-form');
  await until(async () => (await app.storage.read()).categoryIcons.plajlar === '🏖️', 'A new category lost its icon');
  action('add-category');
  $('category-name').value = 'Kafeler';
  submit('category-form');
  await until(async () => (await app.storage.read()).categories.includes('Kafeler'), 'A category without a chosen icon was not added');
  assert.equal((await app.storage.read()).categoryIcons.kafeler, undefined);
});

test('an archive without categories says so in the picker, and the place form uses the same picker', async t => {
  const places = [makePlace({ name: 'Museum' })];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, document, fire, submit } = app;
  document.querySelector('[data-action="edit-place"]').click();
  const field = $('place-category');
  field.focus();
  assert.equal($('place-category-list').textContent, 'Henüz kategori yok. Bir ad yazarak oluştur.');
  assert.equal(field.hasAttribute('aria-activedescendant'), false);
  key(app, field, 'ArrowDown');
  assert.equal(key(app, field, 'Enter').defaultPrevented, false, 'With no rows Enter submits the form');
  field.value = 'Müzeler';
  fire(field, 'input');
  assert.equal(selected(app, 'place-category-list'), '“Müzeler” kategorisini oluştur');
  key(app, field, 'Enter');
  assert.equal(field.value, 'Müzeler');
  submit('place-form');
  await until(async () => (await app.storage.read()).categories.includes('Müzeler'), 'The place form did not keep the picked category');
});

test('dialogs reached from another dialog lead back to it', async t => {
  const places = [
    makePlace({ name: 'Mavi Fincan', sourceCategory: 'Kafe' }),
    makePlace({ name: 'Eski Değirmen' }),
  ];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action } = app;
  action('import');
  action('add-place', $('import-dialog'));
  assert.equal($('place-title').textContent, 'Yeni yer');
  const back = $('place-dialog').querySelector('[data-action="dialog-return"]');
  assert.deepEqual([back.hidden, back.textContent.trim()], [false, 'Yer ekle']);
  back.click();
  assert.deepEqual([$('place-dialog').open, $('import-dialog').open], [false, true]);
  app.close('import-dialog');

  // The AI dialog's offer to try the rules first leads back to the AI from the preview.
  action('ai-categorize');
  action('suggest-categories', $('ai-dialog'));
  assert.deepEqual([$('suggestions-ai-back').hidden, $('suggestions-ai-back-label').textContent], [false, 'Yapay zekayla ayır']);
  action('back-to-ai', $('suggestions-dialog'));
  assert.equal($('ai-dialog').open, true);
});

test('back and forward close the open window, ask before losing changes and never redirect a category edit', async t => {
  const places = [makePlace({ name: 'Museum', category: 'Kültür' }), makePlace({ name: 'Lake', category: 'Doğa' })];
  const app = await archive(t, { vault: { places, categories: ['Kültür', 'Doğa'] } });
  const { $, window, document, action, fire, submit, answer } = app;
  const view = name => document.querySelector(`[data-view="category"][data-name="${name}"]`).click();
  view('Doğa');
  view('Kültür');
  // An untouched window closes along with the page it belonged to.
  action('edit-category');
  window.history.back();
  await until(() => $('view-title').textContent.includes('Doğa'), 'Back did not change the page');
  assert.equal($('category-dialog').open, false, 'The window stayed over a page it does not belong to');

  // A changed window asks first. Kept, it stays open, and saving renames the category it was opened for.
  window.history.forward();
  await until(() => $('view-title').textContent.includes('Kültür'), 'Forward did not reopen the page');
  action('edit-category');
  $('category-name').value = 'Sanat';
  fire($('category-name'), 'input');
  window.history.back();
  await until(() => $('confirm-dialog').open, 'Leaving a changed window did not ask');
  assert.match($('view-title').textContent, /Doğa/);
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  assert.equal($('confirm-dialog').open, true, 'A question on screen waits for its answer');
  await answer(false);
  assert.equal($('category-dialog').open, true);
  submit('category-form');
  await until(async () => (await app.storage.read()).categories.includes('Sanat'), 'The category was not renamed');
  assert.deepEqual([...(await app.storage.read()).categories].sort(), ['Doğa', 'Sanat'], 'The category behind the window was renamed instead');
});

test('the filter panel opens and closes, remembers its state, and clears only the filters', async t => {
  const address = 'Calle Mayor 1, 28013 Madrid, İspanya';
  const places = [makePlace({ name: 'Luna', rating: '4.5', address }), makePlace({ name: 'Sol', rating: '3.1', address })];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action, input } = app;
  assert.equal($('filter-options').hidden, true, 'The panel starts closed');
  action('toggle-filters');
  assert.equal($('filter-options').hidden, false);
  assert.equal(app.window.localStorage.getItem('placesvault:filters-open'), '1');
  input('search', 'lu', 'input');
  input('minimum-rating', '4');
  assert.deepEqual([$('filter-count').textContent, $('filter-clear').hidden], ['1', false]);
  assert.equal($('filter-toggle').getAttribute('aria-label'), 'Filtreler, 1 etkin');
  action('clear-filters');
  assert.deepEqual([$('minimum-rating').value, $('search').value, $('filter-clear').hidden], ['', 'lu', true]);
  assert.equal(app.document.activeElement, $('filter-toggle'));
  $('country-toggle').click();
  assert.equal($('country-panel').hidden, false);
  action('toggle-filters');
  assert.equal($('country-panel').hidden, true, 'Closing the panel closes its open lists');
  assert.equal(app.window.localStorage.getItem('placesvault:filters-open'), '');

  const file = await archive(t, { vault: { places, categories: [] }, url: 'http://placesvault.test/' });
  file.action('toggle-filters');
  assert.equal(file.$('filter-options').hidden, false, 'Without storage the panel still opens for this visit');

  const remembered = await archive(t, { vault: { places, categories: [] }, settings: { 'placesvault:filters-open': '1' } });
  assert.equal(remembered.$('filter-options').hidden, false);
});

test('help opens at the part that answers the question, and the AI answer is counted as it is pasted', async t => {
  const places = [makePlace({ name: 'Eski Değirmen' })];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action, fire } = app;
  action('help');
  assert.deepEqual(['maps', 'takeout', 'privacy'].map(part => $(`${part}-guide`).open), [false, true, false]);
  assert.equal($('maps-guide').hidden, true, 'The single file has no Maps capture to explain');
  app.close('help-dialog');
  action('ai-categorize');
  const code = $('ai-prompt').value.match(/^([a-z0-9]+) \| Eski Değirmen/m)?.[1];
  assert.ok(code, 'The prompt lists the place with its code');
  $('ai-answer').value = `${code} | Restoranlar`;
  fire($('ai-answer'), 'input');
  assert.equal($('ai-answer-hint').textContent, '1 yerin kategorisi okundu. Önizlemede kontrol edip uygula.');
  assert.equal($('ai-answer-hint').classList.contains('is-ready'), true);
  $('ai-answer').value = 'nothing useful';
  fire($('ai-answer'), 'input');
  assert.match($('ai-answer-hint').textContent, /Henüz “kod \| kategori” satırı/);
  $('ai-answer').value = '';
  fire($('ai-answer'), 'input');
  assert.match($('ai-answer-hint').textContent, /alt alta/);

  const extension = await archive(t, { vault: { places, categories: [] }, url: 'chrome-extension://fixture/extension/archive.html' });
  extension.action('help');
  assert.deepEqual([extension.$('maps-guide').hidden, extension.$('maps-guide').open], [false, true]);
  extension.close('help-dialog');
  extension.action('takeout-help');
  assert.equal(extension.$('takeout-guide').open, true);
});

test('category icons are checked, travel with backups and follow their categories', async t => {
  const { categoryIconValue, categoryIconsValue, parseJson } = await import('../src/places.mjs');
  const { backupContent, replaceWithBackup } = await import('../src/backup.mjs');
  const { readFiles } = await import('../src/files.mjs');
  assert.deepEqual(['🍕', ' 🇹🇷 ', '🏳️‍🌈', 'abc', '1️⃣', '🍕'.repeat(9), 5, undefined].map(categoryIconValue),
    ['🍕', '🇹🇷', '🏳️‍🌈', '', '', '', '', '']);
  assert.deepEqual(categoryIconsValue(null, ['Kafe']), {});
  assert.deepEqual(categoryIconsValue({ Kafe: '☕', Gone: '🍕', Bad: 'x' }, ['Kafe', 'Bad']), { kafe: '☕' });

  const place = makePlace({ name: 'Luna', category: 'Kafe' });
  const plain = JSON.parse(backupContent({ places: [place], categories: ['Kafe'] }, 1));
  assert.equal('categoryIcons' in plain, false, 'A backup without icons looks as it always did');
  const text = backupContent({ places: [place], categories: ['Kafe'], categoryIcons: { kafe: '🫖' } }, 1);
  const backup = parseJson(text, 'PlacesVault.json');
  assert.deepEqual(backup.categoryIcons, { kafe: '🫖' });
  assert.equal('categoryIcons' in parseJson(JSON.stringify(plain), 'old.json'), false);
  assert.deepEqual(replaceWithBackup({ places: [], categories: [] }, backup).categoryIcons, { kafe: '🫖' });
  assert.deepEqual(replaceWithBackup({ places: [], categories: [] }, parseJson(JSON.stringify(plain), 'old.json')).categoryIcons, {});
  const read = await readFiles([new File([text], 'PlacesVault.json')]);
  assert.deepEqual(read.categoryIcons, { kafe: '🫖' });

  // A restore that merges keeps the icons already chosen here and adds the backup's for the rest.
  const app = await archive(t, { vault: { places: [], categories: ['Kafe', 'Park'], categoryIcons: { park: '🌲' } } });
  app.action('import');
  app.upload([new File([backupContent({ places: [place], categories: ['Kafe', 'Park'], categoryIcons: { kafe: '🫖', park: '🏕️' } }, 1)], 'PlacesVault.json')]);
  await until(async () => (await app.storage.read()).places.length === 1, 'The backup was not merged');
  assert.deepEqual((await app.storage.read()).categoryIcons, { kafe: '🫖', park: '🌲' });
  // Deleting a category takes its icon with it.
  await app.storage.update(vault => ({ categories: vault.categories.filter(name => name !== 'Park') }));
  assert.deepEqual((await app.storage.read()).categoryIcons, { kafe: '🫖' });
});

test('the import history marks places that closed, Archive health says whether weekly backups are on, and storage is kept', async t => {
  const asked = [];
  const storage = { persist: () => { asked.push('persist'); return Promise.reject(new Error('test persistence refused')); } };
  Object.defineProperty(globalThis.navigator, 'storage', { configurable: true, value: storage });
  t.after(() => { delete globalThis.navigator.storage; });
  const park = makePlace({ name: 'Park', sourceStatus: 'closed_permanently' });
  const entry = { id: 'history-closed-01', date: Date.now(), source: 'maps', sourceKey: 'one', title: 'Weekend', expected: 1, read: 1, added: 0, matched: 1, closedIds: [park.id] };
  const app = await archive(t, { vault: { places: [park], categories: [], importHistory: [entry] } });
  const { $, action } = app;
  assert.deepEqual(asked, ['persist'], 'The page asks to keep its data');
  action('open-history');
  assert.match($('history-list').textContent, /1 yer Haritalar’da kapanmış/);
  app.close('history-dialog');
  // The single file cannot back up by itself, so its health line says nothing about weekly backups.
  assert.equal($('health-backup-detail').textContent, 'Tarayıcı verisi silinirse yerlerin de gider.');
});

test('each category gets a mark of its own: a guessed icon another category wears gives way to a letter', async t => {
  const categories = ['Kahve kavurucuları', 'Müzeler', 'Antikacılar', 'Kafeler'];
  const app = await archive(t, { vault: { places: [], categories, categoryIcons: { kafeler: '☕' } } });
  const { $, fire, action } = app;
  const marks = () => Object.fromEntries([...$('category-nav').querySelectorAll('[data-name]')].map(item =>
    [item.dataset.name, item.querySelector('.emoji-mark, .monogram').textContent]));
  // The hand-picked ☕ wins over the guess for coffee roasters, which comes first; antiques no longer look like museums.
  assert.deepEqual(marks(), { 'Kahve kavurucuları': 'K', Müzeler: '🏛️', Antikacılar: '🏺', Kafeler: '☕' });
  action('add-category');
  $('category-name').value = 'Kahve evleri';
  fire($('category-name'), 'input');
  assert.equal($('category-auto-icon').textContent, 'K Otomatik', 'A new name shows the mark it would get');
  $('category-name').value = 'Plajlar';
  fire($('category-name'), 'input');
  assert.equal($('category-auto-icon').textContent, '🏖️ Otomatik');
});

test('a source list goes on its own or with the places only it holds, and either can be taken back', async t => {
  const pizza = 'Madrid - Pizza';
  const uno = makePlace({ name: 'Uno', lists: [pizza] });
  const due = makePlace({ name: 'Due', lists: [pizza, 'Hafta sonu'] });
  const park = makePlace({ name: 'Park', lists: ['Hafta sonu'] });
  const solo = makePlace({ name: 'Tek', lists: ['Solo'] });
  const app = await archive(t, { vault: { places: [uno, due, park, solo], categories: [] } });
  const { $, document, action, fire, submit } = app;
  const said = () => $('notice').querySelector('p')?.textContent;
  const lists = async () => Object.fromEntries((await app.storage.read()).places.map(place => [place.name, place.lists]));
  const openList = name => document.querySelector(`#list-nav [data-name="${name}"]`).click();
  const press = name => {
    const button = document.createElement('button');
    button.dataset.action = name;
    document.body.append(button);
    button.click();
    button.remove();
  };
  assert.equal($('remove-list').hidden, true, 'Only a list page offers this');
  press('remove-list');
  assert.equal($('list-dialog').open, false);
  press('undo-list');

  // A list whose places are only in it says so without mentioning other lists.
  openList('Solo');
  action('remove-list');
  assert.equal($('list-delete-detail').textContent, 'Yalnız bu listede olan 1 yer arşivden silinir. Listeyi yeniden aktarırsan silinen yerler geri gelmez.');
  action('remove-list');
  assert.equal($('list-dialog').open, true, 'A second press leaves the open window alone');
  app.close('list-dialog');

  openList(pizza);
  assert.equal($('remove-list').hidden, false);
  action('remove-list');
  assert.equal($('list-caption').textContent, '“Madrid - Pizza” listesinde 2 yer var. Yerlere ne olsun?');
  assert.equal($('list-keep-detail').textContent, '2 yer arşivinde kalır; yalnız bu listede olduklarını gösteren bilgi silinir.');
  assert.equal($('list-delete-detail').textContent,
    'Yalnız bu listede olan 1 yer arşivden silinir; başka listelerde de olan 1 yer kalır. Listeyi yeniden aktarırsan silinen yerler geri gelmez.');
  assert.equal($('list-save').textContent, 'Listeyi kaldır');
  $('list-delete').checked = true;
  fire($('list-delete'), 'change');
  assert.deepEqual([$('list-save').textContent, $('list-save').classList.contains('danger')], ['Listeyi ve 1 yeri sil', true]);
  submit('list-form');
  await until(() => said() === '“Madrid - Pizza” listesi ve yalnız bu listede olan 1 yer silindi.', 'The list and its own places were not removed');
  assert.deepEqual(await lists(), { Due: ['Hafta sonu'], Park: ['Hafta sonu'], Tek: ['Solo'] });
  assert.equal($('view-title').textContent, 'Tüm yerler');
  action('undo-list');
  await until(() => said() === '“Madrid - Pizza” listesi geri getirildi.', 'The removal was not taken back');
  assert.deepEqual(await lists(), { Uno: [pizza], Due: ['Hafta sonu', pizza], Park: ['Hafta sonu'], Tek: ['Solo'] });

  // Only the list: every place stays. A place given the list again before the undo is not given it twice.
  openList(pizza);
  action('remove-list');
  submit('list-form');
  await until(() => said() === '“Madrid - Pizza” listesi kaldırıldı; 2 yer arşivinde duruyor.', 'The list alone was not removed');
  assert.deepEqual(await lists(), { Uno: [], Due: ['Hafta sonu'], Park: ['Hafta sonu'], Tek: ['Solo'] });
  await app.storage.update(vault => ({ places: vault.places.map(place => place.name === 'Uno' ? { ...place, lists: [pizza] } : place) }));
  action('undo-list');
  await until(() => said() === '“Madrid - Pizza” listesi geri getirildi.', 'Taking back the list alone failed');
  assert.deepEqual(await lists(), { Uno: [pizza], Due: ['Hafta sonu', pizza], Park: ['Hafta sonu'], Tek: ['Solo'] });

  // A list removed elsewhere while the window is open is reported, not saved.
  openList(pizza);
  action('remove-list');
  await app.storage.update(vault => ({ places: vault.places.map(place => ({ ...place, lists: place.lists.filter(list => list !== pizza) })) }));
  submit('list-form');
  await until(() => !$('list-error').hidden, 'A vanished list was not reported');
  assert.equal($('list-error').textContent, 'Bu liste bu arada kaldırılmış.');
  app.close('list-dialog');

  // A failed undo keeps the way back, and an undo made for the other archive does nothing.
  openList('Solo');
  action('remove-list');
  submit('list-form');
  await until(() => /“Solo” listesi kaldırıldı/.test(said()), 'Solo was not removed');
  action('demo');
  press('undo-list');
  action('exit-demo');
  await changeStorageVersion(app, t);
  action('undo-list');
  await until(() => said() === 'Liste geri getirilemedi.', 'A failed undo was not reported');
  assert.ok($('notice').querySelector('[data-action="undo-list"]'));

  // A list whose places are all in other lists too has nothing of its own to delete.
  const both = await archive(t, { vault: { places: [makePlace({ name: 'İkili', lists: ['X', 'Y'] })], categories: [] } });
  both.document.querySelector('#list-nav [data-name="X"]').click();
  both.action('remove-list');
  assert.deepEqual([both.$('list-delete').disabled, both.$('list-delete-detail').textContent],
    [true, 'Bu listedeki yerlerin hepsi başka listelerde de var; silinecek yer yok.']);
});

test('any emoji can be typed or pasted as a category’s icon, and anything else is refused', async t => {
  const app = await archive(t, { vault: { places: [], categories: ['Kafeler'] } });
  const { $, action, fire, submit } = app;
  action('add-category');
  $('category-name').value = 'Tek boynuzlu';
  fire($('category-name'), 'input');
  const own = $('category-own-emoji');
  own.value = 'abc';
  fire(own, 'input');
  assert.deepEqual([$('category-own-emoji-hint').textContent, own.hasAttribute('aria-invalid')], ['Buraya yalnız bir emoji yaz.', true]);
  own.value = '🦄';
  fire(own, 'input');
  assert.equal(own.hasAttribute('aria-invalid'), false);
  assert.match($('category-own-emoji-hint').textContent, /Windows \+ nokta/);
  assert.equal($('category-emojis').querySelector('input:checked').value, '🦄', 'The typed emoji becomes the chosen tile');
  submit('category-form');
  await until(async () => (await app.storage.read()).categoryIcons?.['tek boynuzlu'] === '🦄', 'The typed emoji was not saved');
});
