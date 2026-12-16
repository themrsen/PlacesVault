import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { archive, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';
import { zipFile } from './helpers/zip.mjs';

const names = app => app.visibleRows().map(row => row.querySelector('strong').textContent);
const historyEntry = fields => ({
  title: 'Weekend', source: 'maps', date: 1765000000000, read: 2, expected: 2, initialExpected: 2, previousRead: null,
  rejected: false, matched: 0, added: 0, pending: 0, skipped: 0, duplicateRows: 0, issues: 0, reviews: 0, updated: null, lists: [],
  ...fields,
});

test('list, facet, metric and nearby views treat missing values as absent and reset when their source disappears', async t => {
  const alpha = makePlace({ name: 'Alpha', lists: ['Weekend'], city: 'Madrid', sourceCategory: 'Cafe', rating: '4.5', reviewCount: '100', latitude: 40, longitude: -3 });
  const beta = makePlace({ name: 'Beta', lists: ['Weekend'], city: 'Toledo', sourceCategory: 'Park', latitude: 40.02, longitude: -3 });
  const gamma = makePlace({ name: 'Gamma', lists: ['Trip'], personalTags: ['Trip'], visitStatus: 'planned' });
  const app = await archive(t, { vault: { places: [alpha, beta, gamma], categories: [] } });
  const { $, document, action, input, flush } = app;
  const listView = () => document.querySelector('[data-view="list"][data-name="Weekend"]').click();
  listView();
  assert.deepEqual(names(app), ['Alpha', 'Beta']);
  const cityBox = [...$('city-options').querySelectorAll('input')].find(item => item.value === 'madrid');
  cityBox.checked = true;
  app.fire(cityBox, 'change');
  assert.deepEqual(names(app), ['Alpha']);
  action('clear-multi', $('city-field'));
  assert.deepEqual(names(app), ['Alpha', 'Beta']);
  const types = () => [...$('city-options').querySelectorAll('input')];
  const pick = value => {
    const box = types().find(item => item.value === value);
    box.checked = !box.checked;
    app.fire(box, 'change');
  };
  action('toggle-multi', $('city-field'));
  assert.equal($('city-panel').hidden, false);
  assert.equal($('city-toggle').getAttribute('aria-expanded'), 'true');
  assert.deepEqual(types().map(box => box.closest('label').textContent), ['Madrid1', 'Toledo1']);
  pick('toledo');
  assert.deepEqual(names(app), ['Beta']);
  assert.equal($('city-summary').textContent, 'Toledo');
  pick('madrid');
  assert.deepEqual(names(app), ['Alpha', 'Beta']);
  assert.equal($('city-summary').textContent, '2 şehir');
  assert.match(app.window.location.hash, /sehir=madrid&sehir=toledo|sehir=toledo&sehir=madrid/);
  input('city-search', 'to', 'input');
  assert.deepEqual(types().map(box => [box.value, box.checked]), [['toledo', true]]);
  input('city-search', 'zz', 'input');
  assert.equal($('city-empty').hidden, false);
  input('city-search', '', 'input');
  // Escape and clicks elsewhere close the list, as with a select menu.
  app.fire($('city-search'), 'keydown');
  $('city-search').dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal($('city-panel').hidden, true);
  $('city-search').dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  action('toggle-multi', $('city-field'));
  $('view-title').click();
  assert.equal($('city-panel').hidden, true);
  pick('madrid');
  assert.deepEqual(names(app), ['Beta']);
  action('clear-multi', $('city-field'));
  assert.deepEqual(names(app), ['Alpha', 'Beta']);
  assert.equal($('city-summary').textContent, 'Tüm şehirler');
  input('minimum-rating', '4');
  assert.deepEqual(names(app), ['Alpha']);
  input('minimum-rating', '');
  input('minimum-reviews', '50', 'input');
  assert.deepEqual(names(app), ['Alpha']);
  action('home');
  input('personal-tag', 'trip');
  assert.deepEqual(names(app), ['Gamma']);
  input('personal-tag', '');
  input('visit-filter', 'unassigned');
  assert.deepEqual(names(app), ['Alpha', 'Beta']);
  input('visit-filter', '');
  input('sort', 'rating');
  assert.deepEqual(names(app), ['Alpha', 'Beta', 'Gamma']);
  action('toggle-filters');
  action('toggle-filters');
  assert.equal($('filter-toggle').getAttribute('aria-expanded'), 'false');

  listView();
  await app.storage.update(vault => ({ places: vault.places.map(place => ({ ...place, lists: place.lists.filter(list => list !== 'Weekend') })) }));
  await flush();
  assert.equal($('view-title').textContent, 'Tüm yerler');

  document.querySelector(`[data-action="edit-place"][data-id="${alpha.id}"]`).click();
  action('place-nearby');
  assert.deepEqual(names(app), ['Beta']);
  assert.match(app.visibleRows()[0].textContent, /2,2 km/);
  action('home');
  $('nearby-radius').querySelector('input[value="20"]').click();
  assert.equal($('view-title').textContent, 'Tüm yerler');
  document.querySelector(`[data-action="edit-place"][data-id="${alpha.id}"]`).click();
  action('place-nearby');
  await app.storage.update(vault => ({ places: vault.places.map(place => place.id === alpha.id ? { ...place, latitude: null, longitude: null } : place) }));
  await flush();
  assert.equal($('view-title').textContent, 'Tüm yerler');
});

test('import history shows rejected and open-ended reads, follows the address bar and keeps focus across refreshes', async t => {
  const app = await archive(t);
  const { $, window, document, action, close } = app;
  action('open-history');
  assert.equal($('history-empty').hidden, false);
  action('open-history');
  close('history-dialog');
  await app.storage.update(() => ({ importHistory: [
    historyEntry({ id: 'entry-rejected-01', title: 'Rejected', read: 3, rejected: true }),
    historyEntry({ id: 'entry-open-ended-01', title: 'Open ended', expected: null, initialExpected: null,
      coverage: { total: 2, incomplete: 0, missing: { link: 0, coordinates: 0, rating: 0, reviews: 0, category: 0 } } }),
  ] }));
  await app.flush();
  window.location.hash = '#aktarma-gecmisi';
  await until(() => $('history-dialog').open, 'The history link did not open the dialog');
  const [rejected, openEnded] = [...$('history-list').querySelectorAll('.history-item')].map(item => item.textContent);
  assert.match(rejected, /3 \/ 2 yer okundu · bu denemede yer kaydedilmediSayı uyuşmadı$/);
  assert.doesNotMatch(rejected, /Arşivde zaten vardı/);
  assert.match(openEnded, /yer okundu \(toplam bilinmiyor\)/);
  assert.match(openEnded, /temel alanları doluydu/);
  const summary = $('history-list').querySelectorAll('summary')[1];
  summary.focus();
  await app.flush();
  assert.equal(document.activeElement.closest('.history-item').dataset.id, 'entry-open-ended-01');
  document.body.insertAdjacentHTML('beforeend', '<button type="button" data-action="review-unseen" data-id="entry-rejected-01">Stale</button>');
  document.body.lastElementChild.click();
  assert.equal($('history-dialog').open, true);
  window.location.hash = '';
  await until(() => !$('history-dialog').open, 'Clearing the link did not close the dialog');
  action('open-history');
  document.activeElement.blur();
  close('history-dialog');
  assert.equal(document.activeElement, $('history-button'));
});

test('file imports report ZIP progress, skipped rows and category-only backups, and ignore idle or empty requests', async t => {
  const app = await archive(t);
  const { $, window, action, upload, close } = app;
  action('import');
  action('import');
  assert.equal($('import-dialog').open, true);
  action('cancel-import');
  action('pick-files');
  action('pick-takeout');
  upload([]);
  assert.equal($('import-feedback').hidden, true);
  const progress = [];
  const observer = new window.MutationObserver(() => progress.push($('import-feedback').textContent));
  observer.observe($('import-feedback'), { childList: true, subtree: true, characterData: true });
  upload([zipFile([['First.csv', 'Name,Rating\nPark,4.7'], ['Second.csv', 'Name,Rating\nGarden,4.6\n,4.1']], 'Places.zip')]);
  await until(() => /2 yeni yer eklendi, 1 satır atlandı\. 1 yer için kategori tahmini var\./.test(notice(app)), 'The ZIP import did not finish');
  observer.disconnect();
  assert.ok(progress.some(text => /Arşivdeki dosya 2 \/ 2/.test(text)), progress.join('\n'));
  upload([csv(JSON.stringify({ format: 'placesvault-v1', places: [], categories: ['Extra'] }), 'Backup.json')]);
  await until(() => $('notice').querySelector('p')?.textContent === 'Arşiv yedeği eklendi.', 'A category-only backup was not reported');
  assert.deepEqual((await app.storage.read()).categories, ['Extra'], 'An import never writes a category by itself');
  close('import-dialog');
});

test('a Takeout preview reports duplicate, skipped, filtered and unreadable rows and saves what it can', async t => {
  const first = makePlace({ name: 'Cafe', lists: ['Weekend'], mapsUrl: map(1), sourceNotes: [{ list: 'Weekend', text: 'Captured note' }] });
  const second = makePlace({ name: 'Cafe', lists: ['Weekend'], mapsUrl: map(2) });
  const app = await archive(t, { vault: { places: [first, second], categories: [] } });
  const { $, action, upload } = app;
  const weekend = `Title,URL,Note,Tags,Comment\nCafe,,Imported note,,\nNew Spot,${map(7)},,,\nNew Spot,${map(7)},,,\nBroken link,https://example.org/x,,,\n,,Note without a place,,`;
  const saved = zipFile([['Trip.csv', `Title,URL,Note,Tags,Comment\nPark,${map(8)},,,\nPage,https://example.org/page,,,`]], 'PlacesVault-Google-Saved-1.zip');
  upload([csv(weekend, 'Weekend.csv'), saved, csv('Unrecognized header', 'Broken.csv')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  const caption = $('takeout-caption').textContent;
  assert.match(caption, /1 tekrar birleştirildi/);
  assert.match(caption, /1 satır atlandı/);
  assert.match(caption, /2 Haritalar dışı kayıt atlandı/);
  assert.match($('takeout-error').textContent, /1 dosya okunamadı/);
  assert.match($('takeout-candidates').textContent, /Captured note/);
  app.fire($('takeout-candidates'), 'change');
  assert.equal($('takeout-pending').textContent, '1');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'The Takeout preview was not saved');
  assert.match(notice(app), /2 yeni yer eklendi, 1 yer bekletildi/);
});

test('Takeout previews without new rows explain themselves and stale controls do nothing after closing', async t => {
  const park = makePlace({ name: 'Park', lists: ['Weekend'], mapsUrl: map(1) });
  const app = await archive(t, { vault: { places: [park], categories: [] } });
  const { $, action, upload, close } = app;
  const review = { type: 'Feature', geometry: { type: 'Point', coordinates: [-3, 40] }, properties: {
    google_maps_url: map(1), five_star_rating_published: 4, review_text_published: 'Nice', date: '2026-01-02',
  } };
  upload([csv(JSON.stringify(review), 'Reviews.json')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'A reviews-only preview did not open');
  assert.equal($('takeout-unchanged').textContent, 'Değerlendirmelerin için eşleşen yeni bilgi bulunamadı.');
  assert.equal($('takeout-apply').disabled, false);
  close('takeout-dialog');
  action('apply-takeout');
  assert.equal((await app.storage.read()).places[0].myReview, undefined);
  const weekend = () => csv(`Title,URL,Note,Tags,Comment\nPark,${map(1)},,,`, 'Weekend.csv');
  upload([weekend()], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The first Takeout preview did not open');
  action('apply-takeout');
  await until(() => /1 yer tamamlandı/.test(notice(app)), 'The first Takeout preview was not saved');
  const backup = { format: 'placesvault-v1', places: [], categories: [], importHistory: [
    historyEntry({ id: 'entry-restored-01', source: 'file', title: 'Earlier import', expected: null, initialExpected: null }),
  ] };
  upload([weekend(), csv(JSON.stringify(backup), 'Backup.json')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'A history-only preview did not open');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'The history-only preview was not saved');
  assert.match($('notice').querySelector('p').textContent, /^Takeout arşivi işlendi\. 1 yer için kategori tahmini var\. 1 yerde eksik alan var\.$/);
});

test('a temporary session warns after a Takeout save, and exports explain places without coordinates', async t => {
  const app = await archive(t, { persistent: false });
  const { $, action, upload } = app;
  upload([csv(`Title,URL,Note,Tags,Comment\nPark,${map(1)},,,\nLibrary,,,,`, 'Weekend.csv')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The preview did not open');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'The preview was not saved');
  assert.match(notice(app), /2 yeni yer eklendi\..*JSON yedeği indir/);
  action('edit-place');
  $('place-form').elements.namedItem('address').value = 'Calle Mayor 1';
  app.submit('place-form');
  await until(() => !$('place-dialog').open, 'The address was not saved');
  action('export');
  assert.equal($('export-geo-count').textContent, 'Bu kapsamda koordinatlı yer yok.');
  assert.equal($('export-gpx-count').textContent, 'Bu kapsamda koordinatlı yer yok.');
  assert.equal($('export-kml-count').textContent, 'Bu kapsamda koordinatlı yer yok.');
  assert.ok($('export-kml').disabled);
  action('export-print');
  assert.match($('print-sheet').querySelector('.printed-address').textContent, /Calle Mayor 1/);
  app.close('export-dialog');
  const downloads = app.downloads.length;
  action('export-csv');
  assert.equal(app.downloads.length, downloads);
});

test('language changes cannot interrupt an import or erase temporary places', async t => {
  const app = await archive(t, { persistent: false });
  const { $, input, upload, action } = app;
  upload([csv(`Title,URL,Note,Tags,Comment\nPark,${map(1)},,,`, 'Weekend.csv')], 'takeout-input');
  input('language', 'en-US');
  assert.equal($('language').value, 'tr');
  await until(() => $('takeout-dialog').open, 'The preview did not open');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'The preview was not saved');
  input('language', 'en-US');
  assert.match(notice(app), /Geçici arşiv/);
  assert.equal(app.visibleRows().length, 1);
  assert.equal(app.window.localStorage.getItem('placesvault:language'), null);
});
