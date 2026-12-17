import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryPlan } from '../src/categorize.mjs';
import { makePlace } from '../src/places.mjs';
import { planTakeout } from '../src/takeout.mjs';
import { proposedCategory } from '../tools/category-eval.mjs';
import { archive, changeStorageVersion, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const said = app => app.$('notice').querySelector('p')?.textContent;
const synthetic = (app, action) => {
  const button = app.document.createElement('button');
  button.dataset.action = action;
  app.document.body.append(button);
  button.click();
  button.remove();
};
const categoryOf = (fields, categories = []) => {
  const place = makePlace({ name: 'Place', ...fields });
  return proposedCategory(categoryPlan({ places: [place], categories }, new Set([place.id])), place.id);
};

test('proposals follow the Google type, then the name and the list names, and stay out of conflicts', () => {
  const cases = [
    [{ sourceCategory: 'Pizzacı', lists: ['Müzeler'] }, 'Restoranlar', 'The Google type must win over a list name'],
    [{ lists: ['Napoli - Pizza'] }, 'Restoranlar', 'A list keyword after a separator'],
    [{ lists: ['Coffee shop'] }, 'Kafeler', 'A list named exactly like a place type'],
    [{ lists: ['Kahve durakları'] }, 'Kafeler', 'A list keyword inside a longer name'],
    [{ lists: ['Hafta sonu'] }, '', 'A list without a place type'],
    [{ lists: ['Pizza', 'Müzeler'] }, '', 'Lists that disagree'],
    [{ lists: ['Pizza', 'Brunch'] }, 'Restoranlar', 'Lists that agree'],
    [{ sourceCategory: 'Yiyecek ve içecek', lists: ['Müzeler'] }, '', 'A sightseeing list for a food place'],
    [{ sourceCategory: 'Yiyecek ve içecek', lists: ['Tatlı'] }, 'Fırınlar ve Tatlıcılar', 'A food list for a food place'],
    [{ sourceCategory: 'Turistik yer', lists: ['Plajlar'] }, 'Plajlar', 'A sightseeing list for an attraction'],
    [{ sourceCategory: 'Turistik yer', lists: ['Pizza'] }, 'Gezilecek Yerler', 'A food list for an attraction keeps the Google type'],
    [{ sourceCategory: 'Kuru temizlemeci', lists: ['Pizza'] }, '', 'A specific unknown type is not overridden by a list'],
    [{ sourceCategory: 'Eczane', lists: ['Pizza'] }, 'Sağlık Hizmetleri', 'A pharmacy saved in a pizza list is a pharmacy'],
    [{ name: 'Hospital del Parque', lists: ['Napoli - Pizza'] }, 'Sağlık Hizmetleri', 'A hospital’s name wins over its list'],
    [{ name: 'Park Hyatt', lists: ['Oteller'] }, '', 'A name and a list that point to different types'],
    [{ name: 'Luna Café', lists: ['Kahve'] }, 'Kafeler', 'A name and a list that agree'],
  ];
  for (const [fields, expected, reason] of cases) assert.equal(categoryOf(fields), expected, reason);
  assert.equal(categoryOf({ lists: ['Kahve'] }, ['Cafés']), 'Cafés', 'An existing category for the same type is reused');
});

test('a preview covers only the chosen, uncategorized places that the person has not cleared', () => {
  const imported = makePlace({ name: 'Imported', lists: ['Pizza'] });
  const other = makePlace({ name: 'Other', lists: ['Pizza'] });
  const chosen = makePlace({ name: 'Chosen', lists: ['Pizza'], category: 'Akşam' });
  const cleared = makePlace({ name: 'Cleared', lists: ['Pizza'], categorySuggestionDismissed: true });
  const vault = { places: [imported, other, chosen, cleared], categories: ['Akşam'] };
  const scoped = categoryPlan(vault, new Set([imported.id, chosen.id, cleared.id]));
  assert.deepEqual(scoped.groups, []);
  assert.deepEqual(scoped.guesses.map(group => [group.name, group.isNew, group.places]), [['Restoranlar', true, [imported]]]);
  assert.equal(scoped.considered, 1);
  assert.deepEqual(categoryPlan(vault).guesses[0].places, [imported, other]);
});

test('Takeout plans never write categories', () => {
  const vault = { places: [], categories: [] };
  const batch = { places: [], categories: [], takeout: { places: [makePlace({ name: 'Slice', lists: ['Pizza'], mapsUrl: map(1) })], reviews: [] } };
  const plan = planTakeout(vault, batch);
  assert.equal(plan.vault.places[0].category, '');
  assert.deepEqual(plan.vault.categories, []);
  assert.equal('categorized' in plan.summary, false);
});

test('an import offers a preview, and the preview sorts the chosen places, renames, and can be taken back', async t => {
  const app = await archive(t);
  const { $, action, fire, upload } = app;
  upload([csv(`Name,Google Maps URL,Lists\nSlice,${map(1)},Napoli - Pizza\nCrust,${map(2)},Napoli - Pizza\nWalk,${map(3)},Hafta sonu`)]);
  await until(() => /3 yeni yer eklendi\. 2 yer için kategori tahmini var\./.test(notice(app)), 'The import did not offer categories');
  assert.equal((await app.storage.read()).places.filter(place => place.category).length, 0, 'The import wrote a category');
  $('notice').querySelector('[data-action="preview-categories"]').click();
  assert.equal($('suggestions-dialog').open, true);
  assert.match($('suggestions-caption').textContent, /^Son eklenen 3 yerin 2 tanesi için öneri bulundu\. Düzenlemek için kategori adına tıkla\.$/);
  assert.equal($('suggestions-list').children.length, 0);
  assert.equal($('suggestions-unsure').hidden, false);
  assert.equal($('unsure-count').textContent, '2');
  const row = $('unsure-list').querySelector('.suggestion-group');
  assert.match(row.textContent, /^🍽️Yeni2 yerSlice, Crust/);
  assert.equal(row.querySelector('[data-plan-name]').value, 'Restoranlar');
  assert.equal($('suggestions-save').disabled, true, 'Guesses wait to be ticked');
  // A guess starts with its row and its places unticked. Ticking one place leaves the row mixed and
  // chooses only that place; ticking the row chooses every place, unticking it drops them all.
  const check = row.querySelector('[data-group-check]');
  const [slice, crust] = row.querySelectorAll('[data-place-check]');
  const states = () => [check.checked, check.indeterminate, slice.checked, crust.checked];
  assert.deepEqual(states(), [false, false, false, false]);
  assert.equal(row.querySelector('summary').textContent, 'Yerleri tek tek seç');
  assert.equal($('unsure-title-text').textContent, 'Kontrol etmen gerekenler');
  assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla');
  slice.checked = true;
  fire(slice, 'input');
  assert.deepEqual(states(), [false, true, true, false]);
  assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla (1)');
  crust.checked = true;
  fire(crust, 'input');
  assert.deepEqual(states(), [true, false, true, true]);
  check.checked = false;
  fire(check, 'input');
  assert.deepEqual(states(), [false, false, false, false]);
  assert.equal($('suggestions-save').disabled, true);
  check.checked = true;
  fire(check, 'input');
  assert.deepEqual(states(), [true, false, true, true]);
  crust.checked = false;
  fire(crust, 'input');
  assert.deepEqual(states(), [false, true, true, false]);
  assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla (1)');
  const name = row.querySelector('[data-plan-name]');
  name.value = 'Pizza';
  fire(name, 'input');
  assert.equal(slice.checked, true);
  action('apply-suggestions');
  await until(() => said(app) === '1 yer 1 kategoriye ayrıldı. 1 yeni kategori açıldı.', 'The preview was not applied');
  let stored = await app.storage.read();
  assert.deepEqual(stored.places.map(place => [place.name, place.category]), [['Slice', 'Pizza'], ['Crust', ''], ['Walk', '']]);
  assert.deepEqual(stored.categories, ['Pizza']);
  assert.equal(stored.places[0].categoryNew, undefined);
  app.document.querySelector('[data-view="uncategorized"]').click();
  assert.equal($('categorize-bar').hidden, false);
  assert.equal($('categorize-bar-text').textContent, '1 yer için kategori önerisi hazır.');
  action('undo-categorize');
  await until(() => said(app) === 'Kategorilere ayırma geri alındı.', 'The preview was not taken back');
  stored = await app.storage.read();
  assert.deepEqual(stored.places.map(place => place.category), ['', '', '']);
  assert.deepEqual(stored.categories, []);
});

test('the Kategorisiz page opens a preview of the whole archive, with Google types ticked and their places listed', async t => {
  const typed = (name, sourceCategory) => makePlace({ name, sourceCategory });
  const places = [
    typed('Kahve Bir', 'Kafe'), typed('Kahve İki', 'Kahve dükkanı'), typed('Kahve Üç', 'Coffee shop'), typed('Kahve Dört', 'Kafe'),
    typed('Taş Mektep', 'Arkeoloji müzesi'), makePlace({ name: 'Elsewhere', category: 'Kafeler' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, action } = app;
  app.document.querySelector('[data-view="uncategorized"]').click();
  assert.equal($('categorize-page').disabled, false);
  $('categorize-page').click();
  assert.match($('suggestions-caption').textContent, /^Kategorisiz 5 yerin hepsi için öneri bulundu\./);
  const rows = [...$('suggestions-list').children];
  assert.deepEqual(rows.map(row => row.querySelector('[data-plan-name]').value), ['Kafeler', 'Müzeler ve Sanat']);
  assert.equal(rows[0].querySelector('.new-label'), null);
  assert.equal(rows[1].querySelector('.new-label').textContent, 'Yeni');
  assert.equal(rows[0].querySelector('.suggestion-sample').textContent, 'Kahve Bir, Kahve İki, Kahve Üç ve 1 yer daha');
  assert.match(rows[0].querySelector('details').textContent, /^Yerleri tek tek seçKahve BirKafe.*Kahve DörtKafe$/);
  assert.equal(rows[0].querySelectorAll('[data-place-check]:checked').length, 4, 'Google types come ticked, place by place');
  assert.equal(rows[1].querySelector('[data-place-check]').closest('ul').hidden, true, 'One place needs no list of its own');
  assert.equal(rows[1].querySelector('details'), null);
  assert.equal($('suggestions-unsure').hidden, true);
  assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla (5)');
  action('apply-suggestions');
  await until(() => said(app) === '5 yer 2 kategoriye ayrıldı. 1 yeni kategori açıldı.', 'The whole-archive preview was not applied');
  assert.deepEqual((await app.storage.read()).categories, ['Kafeler', 'Müzeler ve Sanat']);
  assert.equal($('categorize-bar').hidden, true, 'Nothing is left to sort');
});

test('unticked places stay proposed, and the Kategorisiz page says when the rules have nothing to offer', async t => {
  const typed = (name, sourceCategory) => makePlace({ name, sourceCategory });
  const places = [
    typed('Kahve Bir', 'Kafe'), typed('Kahve İki', 'Kafe'), typed('Kahve Üç', 'Kafe'),
    makePlace({ name: 'Ada Pastanesi' }), makePlace({ name: 'Walk' }), makePlace({ name: 'Kept', category: 'Kafeler' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, action, fire } = app;
  app.document.querySelector('[data-view="uncategorized"]').click();
  assert.equal($('categorize-bar-text').textContent, '4 yer için kategori önerisi hazır.');
  $('categorize-page').click();
  const plan = $('suggestions-list').querySelector('[data-group="plan:cafes"]');
  const third = plan.querySelector(`[data-place-check="${places[2].id}"]`);
  third.checked = false;
  fire(third, 'input');
  assert.equal($('suggestions-save').textContent, 'Seçilenleri onayla (2)');
  action('apply-suggestions');
  await until(() => said(app) === '2 yer 1 kategoriye ayrıldı.', 'The chosen places were not sorted');
  const stored = await app.storage.read();
  assert.deepEqual(stored.places.map(place => [place.category, place.categorySuggestionDismissed ?? false]), [
    ['Kafeler', false], ['Kafeler', false], ['', false], ['', false], ['', false], ['Kafeler', false],
  ]);
  assert.equal($('categorize-bar-text').textContent, '2 yer için kategori önerisi hazır.', 'Unticked places are proposed again');
  // With only places the rules cannot read left, the preview button waits and an AI assistant is the way on.
  const unread = await archive(t, { vault: { places: [makePlace({ name: 'Walk' })], categories: [] } });
  unread.document.querySelector('[data-view="uncategorized"]').click();
  assert.deepEqual([unread.$('categorize-page').disabled, unread.$('categorize-ai').hidden], [true, false]);
  assert.equal(unread.$('categorize-bar-text').textContent, 'Şu an kurallarla önerilecek kategori yok.');
});

test('a Takeout save offers the preview instead of categorizing', async t => {
  const app = await archive(t, { vault: { places: [], categories: [] } });
  const { $, action, upload } = app;
  upload([csv(`Title,URL,Note,Tags,Comment\nSlice,${map(1)},,,`, 'Pizza.csv')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  assert.doesNotMatch($('takeout-caption').textContent, /kategori/);
  action('apply-takeout');
  await until(() => /1 yeni yer eklendi\. 1 yer için kategori tahmini var\./.test(notice(app)), 'The Takeout notice did not offer categories');
  assert.ok($('notice').querySelector('[data-action="preview-categories"]'));
  action('dismiss');
  action('preview-categories');
  assert.match($('suggestions-caption').textContent, /^Kategorisiz 1 yerin/, 'A dismissed notice no longer limits the preview');
});

test('categories that older versions assigned on import still wait for review', async t => {
  const places = [
    makePlace({ name: 'Slice', category: 'Restoranlar', categoryNew: true }),
    makePlace({ name: 'Crust', category: 'Restoranlar', categoryNew: true }),
    makePlace({ name: 'Walk', category: 'Parklar ve Doğa', categoryNew: true }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Restoranlar', 'Parklar ve Doğa'] } });
  const { $, action, visibleRows } = app;
  $('primary-nav').querySelector('[data-view="auto"]').click();
  assert.equal($('view-title').textContent, 'Otomatik atananlar');
  assert.equal(visibleRows().length, 3);
  assert.ok(visibleRows().every(row => row.querySelector('.row-new-label')?.textContent === 'Otomatik'));
  assert.equal($('category-new-count').textContent, '3 yer otomatik kategorilendi');
  assert.equal($('show-new-only-field').hidden, true, 'Every place in this view is automatic already');
  const restaurants = [...$('category-nav').querySelectorAll('.nav-item')].find(item => /Restoranlar/.test(item.textContent));
  assert.equal(restaurants.getAttribute('aria-description'), '2 otomatik kategori');
  restaurants.click();
  assert.equal($('show-new-only-field').hidden, false);
  $('show-new-only').checked = true;
  app.fire($('show-new-only'), 'change');
  action('mark-category-seen');
  await until(() => $('category-activity').hidden, 'Confirming a category did not clear its badge');
  assert.deepEqual((await app.storage.read()).places.map(place => place.categoryNew === true), [false, false, true]);
  $('primary-nav').querySelector('[data-view="auto"]').click();
  action('mark-category-seen');
  await until(() => $('view-title').textContent === 'Tüm yerler', 'Confirming every automatic category did not return home');
  assert.doesNotMatch($('primary-nav').textContent, /Otomatik atananlar/);
  assert.equal((await app.storage.read()).places.filter(place => place.categoryNew).length, 0);
});

test('taking back a preview waits for its own archive and reports a failed write', async t => {
  const places = [makePlace({ name: 'Kahve', sourceCategory: 'Kafe' }), makePlace({ name: 'Taş', sourceCategory: 'Kafe' })];
  const app = await archive(t, { vault: { places, categories: ['Kafeler'] } });
  const { $, action, fire } = app;
  synthetic(app, 'undo-categorize');
  fire($('suggestions-list'), 'input');
  app.document.querySelector('[data-view="uncategorized"]').click();
  action('suggest-categories');
  action('apply-suggestions');
  await until(() => said(app) === '2 yer 1 kategoriye ayrıldı.', 'Nothing new should be created for an existing category');
  action('demo');
  synthetic(app, 'undo-categorize');
  action('exit-demo');
  await changeStorageVersion(app, t);
  action('undo-categorize');
  await until(() => said(app) === 'Kategoriler geri alınamadı.', 'A failed undo was not reported');
  assert.ok($('notice').querySelector('[data-action="undo-categorize"]'));
});

test('a second undo while the first is writing does nothing', async t => {
  const app = await archive(t, { vault: { places: [makePlace({ name: 'Kahve', sourceCategory: 'Kafe' })], categories: [] } });
  const { action } = app;
  app.document.querySelector('[data-view="uncategorized"]').click();
  action('suggest-categories');
  action('apply-suggestions');
  await until(() => said(app) === '1 yer 1 kategoriye ayrıldı. 1 yeni kategori açıldı.', 'Fixture preview failed');
  action('undo-categorize');
  synthetic(app, 'undo-categorize');
  await until(() => said(app) === 'Kategorilere ayırma geri alındı.', 'Undo did not finish');
  assert.deepEqual((await app.storage.read()).categories, []);
});

test('compact categories keep the active item visible and new groups over the limit require opt-in', async t => {
  const categories = Array.from({ length: 19 }, (_, i) => 'Team ' + (i + 1));
  const places = [makePlace({ name: 'Office', category: 'Team 19' }), makePlace({ name: 'A', sourceCategory: 'Museum' })];
  const app = await archive(t, { vault: { places, categories } });
  const { $, action, fire } = app;
  assert.equal($('category-nav').children.length, 8);
  assert.ok($('category-nav').querySelector('[data-name="Team 19"]'));
  $('category-toggle').click();
  assert.equal($('category-nav').children.length, 19);
  $('category-nav').querySelector('[data-name="Team 16"]').click();
  $('category-toggle').click();
  assert.equal($('category-nav').children.length, 8);
  assert.equal($('category-nav').querySelector('[aria-current]').dataset.name, 'Team 16');
  $('primary-nav').querySelector('[data-view="uncategorized"]').click();
  $('categorize-page').click();
  assert.equal($('category-limit-hint').hidden, false);
  assert.equal($('suggestions-save').disabled, true);
  const row = $('suggestions-list');
  const pick = row.querySelector('[data-group-check]');
  pick.checked = true;
  fire(pick, 'input');
  row.querySelector('[data-plan-name]').value = 'Team 1';
  action('apply-suggestions', $('suggestions-dialog'));
  await until(() => !$('suggestions-dialog').open, 'Preview did not save');
  assert.equal((await app.storage.read()).categories.length, 19);
  assert.match($('health-review-counts').textContent, /Değiştirilen 1/);
  action('undo-categorize');
  await until(() => $('health-reviews').hidden, 'Undo must also undo feedback');
});
