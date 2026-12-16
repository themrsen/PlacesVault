import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { quickAddPrefix } from '../src/quick-add.mjs';
import { archive, changeStorageVersion, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

test('the archive imports a list, filters it at rating and review boundaries, and reports pagination and receipt counts', async t => {
  const app = await archive(t);
  const { $, action, input, visibleRows, upload, close } = app;
  assert.equal($('welcome').hidden, false);
  action('help');
  assert.equal($('help-dialog').open, true);
  close('help-dialog');
  const rows = Array.from({ length: 25 }, (_, index) => `Test Place ${index + 1},${index ? 4.7 : 4.8},${100 + index},Madrid`);
  const source = csv(`Name,Rating,Review count,City\n${rows.join('\n')}`);
  upload([source]);
  await until(() => $('view-caption').textContent === '25 yer', 'No archived imports');
  assert.equal(visibleRows().length, 24);
  action('next');
  assert.equal(visibleRows().length, 1);
  assert.match(visibleRows()[0].textContent, /25/);
  action('prev');
  input('sort', 'rating');
  assert.match(visibleRows()[0].textContent, /^Test Place 1(?!\d)/);
  action('toggle-filters');
  assert.equal($('filter-toggle').getAttribute('aria-expanded'), 'true');
  input('minimum-rating', '4.8');
  assert.equal(visibleRows().length, 1);
  assert.match(visibleRows()[0].textContent, /^Test Place 1(?!\d)/);
  input('minimum-reviews', '-1', 'input');
  assert.equal($('minimum-reviews-error').hidden, false);
  input('minimum-reviews', '101', 'input');
  assert.equal($('minimum-reviews-error').hidden, true);
  assert.equal(visibleRows().length, 0);
  action('clear');
  input('search', 'Test Place 25', 'input');
  assert.equal(visibleRows().length, 1);
  input('sort', 'reviews');
  action('open-history');
  assert.match($('history-list').textContent, /25 satır okundu/);
  close('history-dialog');
  assert.equal(app.window.location.hash, '#/?q=Test+Place+25&sirala=reviews', 'Closing history must restore the view address');
  upload([source]);
  await until(() => /25 kayıt eşleştirildi/.test(notice(app)), 'Repeat import did not produce an updated receipt');
  assert.equal((await app.storage.read()).places.length, 25);
});

test('manual editing rejects invalid fields and conflicting place links, preserves notes, and undoes deletion', async t => {
  const existing = makePlace({ name: 'Cafe', note: 'Original note', mapsUrl: map(1), lists: ['Weekend'] });
  const sameTitle = makePlace({ name: 'Cafe', mapsUrl: map(2), address: 'Second branch' });
  const app = await archive(t, { vault: { places: [existing, sameTitle], categories: [] } });
  const { $, action, fire, submit } = app;
  const field = name => $('place-form').elements.namedItem(name);
  const edit = () => app.document.querySelector(`[data-action="edit-place"][data-id="${existing.id}"]`).click();
  edit();
  field('name').value = ' ';
  submit('place-form');
  assert.match($('place-error').textContent, /Yer adını/);
  field('name').value = 'Cafe';
  field('mapsUrl').value = 'https://example.test/';
  submit('place-form');
  assert.equal(field('mapsUrl').getAttribute('aria-invalid'), 'true');
  fire(field('mapsUrl'), 'input');
  assert.equal(field('mapsUrl').hasAttribute('aria-invalid'), false);
  field('mapsUrl').value = map(1);
  field('rating').value = '5.1';
  submit('place-form');
  assert.equal(field('rating').getAttribute('aria-invalid'), 'true');
  field('rating').value = '4.8';
  field('reviewCount').value = '-1';
  submit('place-form');
  assert.equal(field('reviewCount').getAttribute('aria-invalid'), 'true');
  const paste = new app.window.Event('paste', { cancelable: true });
  Object.defineProperty(paste, 'clipboardData', { value: { getData: () => '4,8 ★ (2.821)' } });
  field('rating').dispatchEvent(paste);
  assert.equal(paste.defaultPrevented, true);
  assert.equal(field('reviewCount').value, '2821');
  field('mapsUrl').value = map(2);
  submit('place-form');
  await until(() => /farklı bir Google/.test($('place-error').textContent), 'The other branch was not rejected');
  field('mapsUrl').value = map(1);
  field('personalTags').value = 'Friends, Friends, Work';
  field('visitStatus').value = 'visited';
  submit('place-form');
  await until(() => !$('place-dialog').open, 'Edit did not save');
  const [updated] = (await app.storage.read()).places;
  assert.deepEqual([updated.note, updated.rating, updated.reviewCount, updated.visitStatus], ['Original note', '4.8', '2821', 'visited']);
  assert.deepEqual(updated.personalTags, ['Friends', 'Work']);
  edit();
  action('delete-place');
  await until(() => /Yer silindi/.test(notice(app)), 'Deletion did not finish');
  assert.equal((await app.storage.read()).places.length, 1);
  action('undo-delete');
  await until(() => /geri eklendi/.test(notice(app)), 'Undo did not finish');
  const { identities, ...restored } = (await app.storage.read()).places.find(place => place.id === updated.id);
  const { identities: previousIdentities, ...original } = updated;
  assert.ok(identities.includes('cid:1'));
  assert.ok(previousIdentities.every(key => identities.includes(key)));
  assert.deepEqual(restored, original);
  action('add-place');
  field('name').value = 'Third branch';
  field('mapsUrl').value = map(1);
  submit('place-form');
  await until(() => /zaten var/.test($('place-error').textContent), 'Duplicate place was not rejected');
  field('mapsUrl').value = map(3);
  submit('place-form');
  await until(() => !$('place-dialog').open, 'New place did not save');
  assert.equal((await app.storage.read()).places.length, 3);
});

test('export scope, print privacy, coordinate formats and JSON backup use the correct records', async t => {
  const near = makePlace({ name: 'Close cafe', note: 'Personal reminder', mapsUrl: map(1), latitude: 40, longitude: -3 });
  const point = makePlace({ name: 'Nearby park', latitude: 40.001, longitude: -3, city: 'Madrid' });
  const unknown = makePlace({ name: 'Other cafe', note: 'Another note' });
  const far = makePlace({ name: 'Far place', latitude: 41, longitude: -3 });
  const app = await archive(t, { vault: { places: [near, point, unknown, far], categories: [] } });
  const { $, action, fire, input, visibleRows, close } = app;
  app.document.querySelector(`[data-action="edit-place"][data-id="${near.id}"]`).click();
  action('place-nearby');
  assert.equal(visibleRows().length, 1);
  assert.match(visibleRows()[0].textContent, /Nearby park/);
  // The radius is a segmented control of radios.
  $('nearby-radius').querySelector('input[value="20"]').click();
  assert.match($('view-caption').textContent, /20 km/);
  action('home');
  input('search', 'cafe', 'input');
  $('select-all').checked = true;
  fire($('select-all'), 'change');
  action('export');
  assert.deepEqual([...$('export-scope').options].map(option => option.value), ['selected', 'current', 'all']);
  assert.equal($('export-geo-count').textContent, '1 yer · Harita ve veri araçları · 1 yer koordinatsız');
  assert.equal($('export-csv-count').textContent, '2 yer · Excel, Numbers veya Google E-Tablolar');
  action('export-print');
  assert.equal(app.printed, 1);
  assert.doesNotMatch($('print-sheet').textContent, /Personal reminder/);
  assert.equal($('print-sheet').querySelector('.printed-category'), null, 'One category needs no group headings');
  const printedLinks = [...$('print-sheet').querySelectorAll('.printed-links')].map(links =>
    [...links.querySelectorAll('a')].map(link => [link.textContent, link.href.split('?')[0]]));
  assert.deepEqual(printedLinks, [
    [['Google Haritalar’da aç', 'https://maps.google.com/'], ['Apple Haritalar’da aç', 'https://maps.apple.com/']],
    [['Google Haritalar’da ara', 'https://www.google.com/maps/search/']],
  ]);
  $('print-notes').checked = true;
  action('export-print');
  assert.match($('print-sheet').textContent, /Personal reminder/);
  app.window.dispatchEvent(new app.window.Event('afterprint'));
  assert.equal($('print-sheet').childElementCount, 0);
  close('export-dialog');
  for (const [format, verify] of [
    ['geo', content => assert.deepEqual(JSON.parse(content).features.map(item => item.properties.name), ['Close cafe'])],
    ['gpx', content => { assert.match(content, /Close cafe/); assert.doesNotMatch(content, /Other cafe/); }],
    ['kml', content => { assert.match(content, /<name>Seçili yerler<\/name>[\s\S]*Close cafe[\s\S]*Personal reminder/); assert.doesNotMatch(content, /Other cafe/); }],
    ['csv', content => { assert.match(content, /Close cafe/); assert.match(content, /Other cafe/); assert.doesNotMatch(content, /Nearby park/); }],
    ['json', content => assert.equal(JSON.parse(content).places.length, 4)],
  ]) {
    action('export');
    action(`export-${format}`);
    const download = app.downloads.at(-1);
    assert.match(download.file, /PlacesVault-/);
    verify(await download.blob.text());
  }
  for (const [scope, title, names] of [['current', 'Tüm yerler', ['Close cafe']], ['all', 'PlacesVault', ['Close cafe', 'Nearby park', 'Far place']]]) {
    action('export');
    input('export-scope', scope);
    action('export-kml');
    const content = await app.downloads.at(-1).blob.text();
    assert.match(app.downloads.at(-1).file, /PlacesVault-\d{4}-\d{2}-\d{2}\.kml$/);
    assert.ok(content.includes(`<Document>\n  <name>${title}</name>`), scope);
    assert.deepEqual([...content.matchAll(/<Placemark><name>([^<]*)/g)].map(match => match[1]), names);
  }
});

test('a printed list with several categories is grouped like a trip plan, uncategorized last', async t => {
  const places = [
    makePlace({ name: 'Zeytin', category: 'Yeme içme', latitude: 40, longitude: -3 }),
    makePlace({ name: 'Kule', latitude: 40.1, longitude: -3 }),
    makePlace({ name: 'Ada', category: 'Açık hava', latitude: 40.2, longitude: -3 }),
    makePlace({ name: 'Börek', category: 'Yeme içme', latitude: 40.3, longitude: -3 }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Yeme içme', 'Açık hava'] } });
  app.action('export');
  app.action('export-print');
  const sheet = app.$('print-sheet');
  assert.deepEqual([...sheet.querySelectorAll('.printed-category')].map(heading => heading.textContent),
    ['Açık hava · 1 yer', 'Yeme içme · 2 yer', 'Kategorisiz · 1 yer']);
  assert.deepEqual([...sheet.querySelectorAll('.printed-group')].map(group => [...group.querySelectorAll('h3')].map(name => name.textContent)),
    [['Ada'], ['Zeytin', 'Börek'], ['Kule']], 'Places keep the scope\'s order inside a category');
});

test('map export cards leave out the count of places without coordinates when every place has them', async t => {
  const places = [makePlace({ name: 'Harbor', latitude: 40, longitude: -3 }), makePlace({ name: 'Ridge', latitude: 41, longitude: -3 })];
  const { $, action } = await archive(t, { vault: { places, categories: [] } });
  action('export');
  assert.equal($('export-geo-count').textContent, '2 yer · Harita ve veri araçları');
  assert.equal($('export-gpx-count').textContent, '2 yer · Telefondaki çevrimdışı harita uygulamaları');
  assert.equal($('export-kml-count').textContent, '2 yer · Google My Maps, Google Earth, Organic Maps');
  assert.equal($('export-print-count').textContent, '2 yer · Yazdırma penceresi açılır');
  assert.equal($('export-json-count').textContent, '2 yer · Kategoriler, notlar ve geçmişle tam yedek');
});

test('a concurrent archive update refreshes a Takeout preview before it can commit', async t => {
  const saved = makePlace({ name: 'Cafe', lists: ['Weekend'] });
  const app = await archive(t, { vault: { places: [saved], categories: [] } });
  const { $, action, upload } = app;
  upload([csv(`Title,URL,Note,Tags,Comment\nCafe,${map(1)},Takeout note,,`, 'Weekend.csv')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'Takeout preview did not open');
  assert.equal($('takeout-updated').textContent, '1');
  await app.storage.update(vault => ({ places: [...vault.places, makePlace({ name: 'Concurrent place' })] }));
  action('apply-takeout');
  await until(() => /bu sırada güncellendi/.test($('takeout-error').textContent), 'Stale Takeout preview was not detected');
  assert.equal((await app.storage.read()).places[0].mapsUrl, '');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'Refreshing and saving Takeout did not finish');
  const { places } = await app.storage.read();
  assert.deepEqual(places.map(place => place.name), ['Cafe', 'Concurrent place']);
  assert.equal(places[0].mapsUrl, map(1));
  assert.deepEqual(places[0].sourceNotes, [{ list: 'Weekend', text: 'Takeout note' }]);
});

test('category decisions cover add, duplicate rejection, rename, suggestions, bulk assignment and removal', async t => {
  const places = [
    makePlace({ name: 'Cafe A', sourceCategory: 'Pizza restoranı', lists: ['One', 'Two', 'Three'] }),
    makePlace({ name: 'Örnek Pastane' }),
    makePlace({ name: 'Unknown location' }),
    makePlace({ name: 'Museum Wing', sourceCategory: 'Museum' }),
  ];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, document, action, submit, fire, close, input } = app;
  const category = () => $('category-form').elements.namedItem('category');
  const name = () => $('view-title').textContent;
  const categoryView = label => {
    const button = [...document.querySelectorAll('[data-view="category"]')].find(item => item.dataset.name === label);
    assert.ok(button, `Category ${label} is missing`);
    button.click();
  };
  action('add-category');
  submit('category-form');
  await until(() => /Bir kategori adı/.test($('category-error').textContent), 'Empty category name was accepted');
  category().value = 'Special';
  submit('category-form');
  await until(() => name() === 'Special', 'Category was not created');
  action('add-category');
  category().value = 'special';
  submit('category-form');
  await until(() => /zaten var/.test($('category-error').textContent), 'A case-insensitive duplicate was accepted');
  close('category-dialog');
  await app.answer(true);
  action('edit-category');
  category().value = 'Outings';
  submit('category-form');
  await until(() => name() === 'Outings', 'Category did not rename');
  action('home');
  input('sort', 'category');
  input('sort', 'recent');
  const checkbox = document.querySelector(`[data-select-place="${places[0].id}"]`);
  checkbox.click();
  action('bulk-category');
  category().value = 'Outings';
  submit('category-form');
  await until(() => !$('category-dialog').open, 'Bulk assignment did not finish');
  categoryView('Outings');
  assert.equal(app.visibleRows().length, 1);
  action('edit-category');
  action('delete-category');
  await app.answer(true);
  await until(() => name() === 'Tüm yerler', 'Category removal did not finish');
  assert.equal((await app.storage.read()).places.length, 4);
  document.querySelector('[data-view="uncategorized"]').click();
  assert.equal(name(), 'Kategorisiz');
  assert.equal(app.visibleRows().length, 4);
  assert.equal($('category-column').hidden, true, 'Kategorisiz has no category to show');
  assert.equal(app.visibleRows()[0].cells.length, 4);
  // Deleting a category does not turn down proposals for its places, so the page can sort them again.
  assert.equal($('categorize-page').disabled, false);
  action('suggest-categories');
  const candidate = $('unsure-list').querySelector('[data-group="guess:bakeries"] [data-group-check]');
  assert.ok(candidate, 'Pastane should be guessed from its name');
  candidate.checked = true;
  fire(candidate, 'input');
  action('apply-suggestions');
  await until(() => !$('suggestions-dialog').open, 'Suggestions did not save');
  const inferred = (await app.storage.read()).places.find(place => place.id === places[1].id);
  assert.equal(inferred.category, 'Fırınlar ve Tatlıcılar');
  categoryView(inferred.category);
  assert.equal($('category-activity').hidden, true, 'A category chosen in the preview needs no second confirmation');
  action('home');
  const currentCheckbox = document.querySelector(`[data-select-place="${places[0].id}"]`);
  currentCheckbox.click();
  currentCheckbox.click();
  $('select-all').checked = true;
  fire($('select-all'), 'change');
  action('unselect');
  assert.equal($('select-all').checked, false);
});

test('cancelled imports do not write partial data, and drag and drop observes modal boundaries', async t => {
  const app = await archive(t, { persistent: false });
  const { $, window, fire, upload, action, close } = app;
  assert.match(notice(app), /kalıcı kayıt açamadı/);
  const content = Promise.withResolvers();
  upload([{ name: 'Pending.csv', size: 30, text: () => content.promise }]);
  fire($('import-dialog'), 'cancel');
  content.resolve('Name,Rating\nPark,4.7');
  await until(() => /Okuma iptal edildi/.test($('import-feedback').textContent), 'Cancel did not reach the importer');
  close('import-dialog');
  upload([csv('not a place', 'Unknown.txt')]);
  await until(() => $('cancel-import').hidden && /Unknown\.txt/.test($('import-feedback').textContent), 'Read failure was not displayed');
  close('import-dialog');
  upload([csv('Name,Rating\n,4.7')]);
  await until(() => /konum kaydı olarak okunamadı/.test($('import-feedback').textContent), 'Invalid row was not counted');
  close('import-dialog');
  const dropFile = csv('Name,Rating\nGarden,4.7');
  const drag = (target, type, files) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { types: files.length ? ['Files'] : [], files } });
    target.dispatchEvent(event);
    return event;
  };
  assert.equal(drag($('welcome-drop'), 'dragover', [dropFile]).defaultPrevented, true);
  assert.ok($('welcome-drop').classList.contains('drop-active'));
  fire($('welcome-drop'), 'dragleave');
  assert.ok(!$('welcome-drop').classList.contains('drop-active'));
  action('help');
  drag(window, 'drop', [dropFile]);
  assert.equal($('import-dialog').open, false);
  assert.equal(drag(window, 'drop', []).defaultPrevented, false);
  close('help-dialog');
  drag(window, 'drop', [dropFile]);
  await until(() => $('view-caption').textContent === '1 yer', 'Dropping a file did not import it');
  assert.match(notice(app), /Oturumu kapatmadan|oturumu kapatmadan/);
});

test('preview choices distinguish homonyms and show imported personal reviews without overwriting Google ratings', async t => {
  const branch = makePlace({ name: 'Cafe', lists: ['Weekend'], sourceCategory: 'Cafe', rating: '4.8', note: 'Long note '.repeat(9) });
  const other = makePlace({ name: 'Cafe', lists: ['Weekend'], city: 'Toledo', mapsUrl: map(2) });
  const recent = makePlace({ name: 'Cafe', lists: ['Weekend'], city: 'Madrid' });
  const app = await archive(t, { vault: { places: [branch, other, recent], categories: [] } });
  const { $, action, fire, upload, visibleRows } = app;
  const review = { type: 'Feature', geometry: { type: 'Point', coordinates: [-3, 40] }, properties: {
    google_maps_url: map(1), five_star_rating_published: 3, review_text_published: 'Own opinion', date: '2026-01-02',
  } };
  upload([csv(`Title,URL,Note,Tags,Comment\nCafe,${map(1)},Imported note,,`, 'Weekend.csv'),
    csv(JSON.stringify(review), 'Reviews.json')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'Missing choices preview');
  assert.equal($('takeout-pending').textContent, '1');
  const select = $('takeout-candidates').querySelector('select');
  assert.equal(select.options.length, 4);
  select.value = branch.id;
  fire(select, 'change');
  assert.equal($('takeout-pending').textContent, '0');
  $('takeout-reviews').checked = false;
  fire($('takeout-reviews'), 'change');
  assert.match($('takeout-reviews-label').textContent, /Kendi Google/);
  $('takeout-reviews').checked = true;
  fire($('takeout-reviews'), 'change');
  action('apply-takeout');
  await until(() => !$('takeout-dialog').open, 'Choice could not be saved');
  const updated = (await app.storage.read()).places.find(place => place.id === branch.id);
  assert.equal(updated.rating, '4.8');
  assert.equal(updated.myReview.rating, 3);
  $('reviewed-only').checked = true;
  fire($('reviewed-only'), 'change');
  assert.equal(visibleRows().length, 1);
  action('edit-place', visibleRows()[0]);
  assert.match($('source-details').textContent, /Own opinion/);
});

test('cross-tab refresh restores active archive history after leaving the demo and preserves receipt details', async t => {
  const place = makePlace({ name: 'Old Park', sourceStatus: 'closed_permanently', personalTags: ['Trip'], visitStatus: 'planned' });
  const entry = {
    id: 'capture-previous-01', title: 'Weekend', source: 'maps', date: 1765000000000, read: 1, expected: 2,
    initialExpected: 3, previousRead: 0, rejected: false, matched: 1, added: 0, pending: 1, skipped: 0,
    duplicateRows: 1, issues: 0, reviews: 0, updated: 1, lists: [{ name: 'Weekend', read: 1 }], unseenIds: [place.id],
    coverage: { total: 1, incomplete: 1, missing: { link: 1, coordinates: 1, rating: 1, reviews: 1, category: 1 } },
  };
  const app = await archive(t, { vault: { places: [], categories: [] } });
  const { $, action, flush, input } = app;
  action('demo');
  assert.equal($('demo-banner').hidden, false);
  action('exit-demo');
  action('demo');
  await app.storage.update(() => ({ places: [place], importHistory: Array.from({ length: 25 }, (_, index) => ({
    ...entry, id: `${entry.id}-${index}`, date: entry.date - index,
  })) }));
  await flush('unrelated');
  assert.equal($('demo-banner').hidden, false);
  await flush('maps-capture');
  assert.equal($('demo-banner').hidden, true);
  input('personal-tag', 'trip');
  input('visit-filter', 'planned');
  input('completeness', 'closed_permanently');
  assert.equal(app.visibleRows().length, 1);
  action('open-history');
  assert.equal($('history-list').children.length, 24);
  await flush();
  action('history-more');
  assert.equal($('history-list').children.length, 25);
  assert.match($('history-list').textContent, /Önceki denemeye göre/);
  action('review-unseen');
  assert.equal($('view-title').textContent, 'Bu okumada görünmeyen yerler');
  assert.equal(app.visibleRows().length, 1);
});

test('extension Quick Add consumes a valid draft and shows a notice for an expired draft', async t => {
  const token = '10000000-0000-0000-0000-000000000001';
  const key = `${quickAddPrefix}${token}`;
  const url = `chrome-extension://fixture/extension/archive.html#yer-ekle=${token}`;
  for (const [label, expired, failed] of [['valid draft', false, false], ['expired draft', true, false], ['read failure', false, true]]) await t.test(label, async t => {
    const drafts = new Map([[key, { name: 'From Google', mapsUrl: map(99), expires: Date.now() + (expired ? -1 : 60000) }]]);
    const app = await archive(t, { url, chrome: { storage: { session: {
      get: async name => {
        if (failed) throw new Error('test draft storage unavailable');
        return { [name]: drafts.get(name) };
      },
      remove: async name => { drafts.delete(name); },
    } } } });
    const { $, submit } = app;
    assert.equal($('open-maps').hidden, false);
    assert.equal($('import-from-maps').hidden, false);
    if (failed) {
      await until(() => /taslağı açılamadı/.test(notice(app)), 'Draft read failure was not reported');
      assert.equal($('place-dialog').open, false);
      return;
    }
    if (expired) {
      await until(() => /taslağının süresi geçti/.test(notice(app)), 'Expired draft was not reported');
      assert.equal($('place-dialog').open, false);
      return;
    }
    await until(() => $('place-dialog').open, 'Quick Add did not load a place');
    assert.equal($('place-form').elements.namedItem('name').value, 'From Google');
    submit('place-form');
    await until(() => !drafts.has(key), 'Saved Quick Add draft was not consumed');
    assert.equal(app.window.location.hash, '');
    assert.equal((await app.storage.read()).places[0].mapsUrl, map(99));
  });
});

test('a concurrent edit prevents stale writes while a later edit can add missing location information', async t => {
  const place = makePlace({ name: 'Cafe', note: 'First note' });
  const other = makePlace({ name: 'Different cafe', mapsUrl: map(2) });
  const app = await archive(t, { vault: { places: [place, other], categories: [] } });
  const { $, document, submit, close } = app;
  const fields = $('place-form').elements;
  const edit = () => document.querySelector(`[data-action="edit-place"][data-id="${place.id}"]`).click();
  edit();
  fields.namedItem('note').value = 'Stale update';
  await app.storage.update(vault => ({ places: vault.places.map(item => item.id === place.id ? { ...item, note: 'New note' } : item) }));
  submit('place-form');
  await until(() => /başka bir sekmede değişti/.test($('place-error').textContent), 'The newer edit was not protected');
  close('place-dialog');
  await app.flush();
  edit();
  assert.equal(fields.namedItem('note').value, 'New note');
  fields.namedItem('mapsUrl').value = map(2);
  submit('place-form');
  await until(() => /başka bir yere kayıtlı/.test($('place-error').textContent), 'The other place identity was not protected');
  fields.namedItem('mapsUrl').value = 'https://www.google.com/maps/place/Cafe/data=!1s0x1:0x1!3d40.4!4d-3.7';
  submit('place-form');
  await until(() => !$('place-dialog').open, 'Location correction did not save');
  const [updated] = (await app.storage.read()).places;
  assert.deepEqual([updated.note, updated.latitude, updated.longitude], ['New note', 40.4, -3.7]);
});

test('archive write and refresh failures surface to the user rather than reporting false success', async t => {
  await t.test('file import write and cross-tab refresh', async t => {
    const app = await archive(t);
    const { $, upload, flush } = app;
    await changeStorageVersion(app, t);
    upload([csv('Name,Rating\nPark,4.7')]);
    await until(() => /Yerler eklenemedi/.test($('import-feedback').textContent), 'A failed write was not reported');
    assert.equal($('import-dialog').open, true);
    await flush();
    assert.match(notice(app), /sayfayı yenile/);
  });
  await t.test('Takeout preview write', async t => {
    const app = await archive(t);
    const { $, action, upload } = app;
    upload([csv(`Title,URL,Note,Tags,Comment\nPark,${map(1)},,,`, 'Weekend.csv')], 'takeout-input');
    await until(() => $('takeout-dialog').open, 'Preview did not open');
    await changeStorageVersion(app, t);
    action('apply-takeout');
    await until(() => /Arşive yazılamadı/.test($('takeout-error').textContent), 'A failed preview write was not reported');
    assert.equal($('takeout-dialog').open, true);
  });
  await t.test('undo write when storage closed', async t => {
    const app = await archive(t, { vault: { places: [makePlace({ name: 'Park' })], categories: [] } });
    app.action('edit-place');
    app.action('delete-place');
    await until(() => /Yer silindi/.test(notice(app)), 'Fixture deletion failed');
    await changeStorageVersion(app, t);
    app.action('undo-delete');
    await until(() => /Yer geri eklenemedi/.test(notice(app)), 'A failed undo was not reported');
    assert.ok(app.$('notice').querySelector('[data-action="undo-delete"]'));
  });
  await t.test('mark new category read while storage is closed', async t => {
    const app = await archive(t, { vault: { places: [makePlace({ name: 'Park', category: 'Test', categoryNew: true })], categories: ['Test'] } });
    app.document.querySelector('[data-view="category"]').click();
    await changeStorageVersion(app, t);
    app.action('mark-category-seen');
    await until(() => !app.$('notice').hidden, 'A failed mark-as-seen was not reported');
    assert.equal(app.$('category-activity').hidden, false);
  });
});

test('a successful mixed import reports unreadable files and refresh removes selections for missing rows', async t => {
  const app = await archive(t);
  const { $, document, upload } = app;
  upload([csv('Name,Rating\nPark,4.7'), csv('unsupported', 'Bad.txt')]);
  await until(() => /Bad\.txt/.test(notice(app)), 'Mixed import did not show file issues');
  assert.ok($('notice').querySelector('details'));
  document.querySelector('[data-select-place]').click();
  assert.equal($('select-all').checked, true);
  await app.storage.update(() => ({ places: [] }));
  await app.flush();
  assert.equal($('select-all').checked, false);
  assert.equal($('welcome').hidden, false);
});

test('category pages put the category beside the title and drop what every row would repeat', async t => {
  const places = [
    makePlace({ name: 'Zeytin', category: 'Kafeler', lists: ['Madrid'] }),
    makePlace({ name: 'Ada', category: 'Kendi listem', lists: ['Madrid'] }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Kafeler', 'Kendi listem'] } });
  const { $, document, visibleRows } = app;
  assert.equal($('storage-mode').textContent, 'Yalnız bu tarayıcıda');
  assert.match($('storage-label').title, /hiçbir sunucuya gönderilmez/);
  assert.equal($('view-mark').hidden, true);
  assert.equal($('category-column').hidden, false);
  // Names start the row; the category column carries the category's mark.
  assert.deepEqual(visibleRows().map(row => [row.cells.length, row.cells[1].querySelector('.emoji-mark, .monogram'), row.cells[3].querySelector('.emoji-mark, .monogram')?.textContent]),
    [[5, null, 'K'], [5, null, '☕']]);
  const open = name => document.querySelector(`#category-nav [data-name="${name}"]`).click();
  open('Kafeler');
  assert.equal($('view-mark').hidden, false);
  assert.equal($('view-mark').textContent, '☕');
  assert.equal($('category-column').hidden, true);
  // The source lists give way to the place's details, one column each.
  assert.deepEqual(visibleRows().map(row => [row.cells.length, row.querySelector('.emoji-mark, .monogram')]), [[8, null]]);
  open('Kendi listem');
  assert.equal($('view-mark').querySelector('.monogram').textContent, 'K');
  app.action('home');
  assert.equal($('view-mark').hidden, true);
  assert.equal($('view-mark').childElementCount, 0);
});

test('category pages show detail columns, and a hidden column stays hidden until shown again', async t => {
  const places = [
    makePlace({ name: 'Zeytin', category: 'Kafeler', lists: ['Madrid'], rating: 4.5, reviewCount: 1200, visitStatus: 'visited',
      personalTags: ['Sakin', 'Kahvaltı'], sourceCategory: 'Kafe' }),
    makePlace({ name: 'Ada', category: 'Kafeler', lists: ['Madrid'] }),
    makePlace({ name: 'Liman', lists: ['Madrid'] }),
  ];
  const vault = { places, categories: ['Kafeler'] };
  const app = await archive(t, { vault });
  const { $, action, document, window, visibleRows } = app;
  const headers = (root = app) => [...root.document.querySelectorAll('#places-table th')].filter(th => !th.hidden).map(th => th.textContent.trim());
  const open = (root = app) => root.document.querySelector('#category-nav [data-name="Kafeler"]').click();
  const details = row => [...row.cells].slice(2, -1).map(cell => cell.textContent);
  const box = key => $('columns-options').querySelector(`input[value="${key}"]`);
  assert.equal($('columns-field').hidden, true);
  assert.deepEqual(headers(), ['', 'Yer', 'Kaynak listeler', 'Kişisel kategori', 'Google Haritalar']);
  assert.equal($('places-table').style.getPropertyValue('--table-min'), '0px');

  open();
  assert.equal($('columns-field').hidden, false);
  assert.equal($('columns-summary').textContent, 'Sütunlar');
  assert.deepEqual(headers(), ['', 'Yer', 'Puan', 'Yorum', 'Ziyaret', 'Kişisel etiketler', 'Google kategorisi', 'Google Haritalar']);
  assert.deepEqual(visibleRows().map(details), [['—', '—', '—', '—', '—'], ['★ 4,5', '1.200', 'Ziyaret edildi', 'Sakin, Kahvaltı', 'Kafe']]);
  assert.equal(visibleRows()[0].querySelector('.column-empty').getAttribute('aria-label'), 'Yok');
  assert.equal(visibleRows()[1].querySelector('.tags-cell .column-text').title, 'Sakin, Kahvaltı');
  // The table keeps room for every shown column; a phone reads them from the line under the name instead.
  assert.equal($('places-table').style.getPropertyValue('--table-min'), '856px');
  const meta = () => visibleRows()[1].querySelector('.place-meta');
  assert.ok(meta().classList.contains('column-meta'));
  assert.equal(meta().title, '★ 4,5 · 1.200 yorum · Kafe · Ziyaret edildi · Sakin · Kahvaltı');

  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1024 });
  action('toggle-columns');
  assert.equal($('columns-panel').hidden, false);
  assert.equal($('columns-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal($('columns-panel').classList.contains('align-end'), false);
  assert.equal(document.activeElement, box('rating'));
  assert.deepEqual([...$('columns-options').querySelectorAll('.multi-name')].map(name => name.textContent),
    ['Puan', 'Yorum sayısı', 'Ziyaret durumu', 'Kişisel etiketler', 'Google kategorisi']);
  box('reviews').click();
  box('tags').click();
  assert.equal(document.activeElement, box('tags'), 'the choice keeps focus in the menu');
  assert.equal($('columns-panel').hidden, false);
  assert.equal(box('tags').checked, false);
  assert.equal($('columns-summary').textContent, 'Sütunlar · 2 gizli');
  assert.equal(window.localStorage.getItem('placesvault:hidden-columns'), '["reviews","tags"]');
  assert.deepEqual(headers(), ['', 'Yer', 'Puan', 'Ziyaret', 'Google kategorisi', 'Google Haritalar']);
  assert.deepEqual(details(visibleRows()[1]), ['★ 4,5', 'Ziyaret edildi', 'Kafe']);
  assert.equal($('places-table').style.getPropertyValue('--table-min'), '636px');
  assert.equal(meta().title, '★ 4,5 · Kafe · Ziyaret edildi');
  const scroller = document.querySelector('.table-scroll');
  const scrollTo = left => {
    Object.defineProperty(scroller, 'scrollLeft', { configurable: true, value: left });
    scroller.dispatchEvent(new window.Event('scroll'));
  };
  scrollTo(120);
  assert.ok(scroller.classList.contains('is-scrolled'));
  scrollTo(0);
  assert.equal(scroller.classList.contains('is-scrolled'), false);

  // The menu closes like a select menu: with Escape or when focus leaves it, and not for anything else.
  const key = name => box('rating').dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true }));
  key('Enter');
  assert.equal($('columns-panel').hidden, false);
  key('Escape');
  assert.equal($('columns-panel').hidden, true);
  assert.equal(document.activeElement, $('columns-toggle'));
  key('Escape');
  const leave = relatedTarget => box('rating').dispatchEvent(new window.FocusEvent('focusout', { bubbles: true, relatedTarget }));
  leave($('search'));
  $('columns-panel').getBoundingClientRect = () => ({ right: 1100 });
  action('toggle-columns');
  assert.equal($('columns-panel').classList.contains('align-end'), true, 'a menu that would run off the window opens leftward');
  leave(null);
  leave(box('type'));
  assert.equal($('columns-panel').hidden, false);
  leave($('search'));
  assert.equal($('columns-panel').hidden, true);
  action('toggle-columns');
  action('toggle-columns', $('columns-panel'));
  assert.equal($('columns-panel').hidden, true);

  // Pages without category columns keep their own layout and close the menu.
  action('toggle-columns');
  action('home');
  assert.equal($('columns-field').hidden, true);
  assert.equal($('columns-panel').hidden, true);
  assert.deepEqual(headers(), ['', 'Yer', 'Kaynak listeler', 'Kişisel kategori', 'Google Haritalar']);
  assert.equal(visibleRows()[2].querySelector('.place-meta').title, '★ 4,5 · 1.200 yorum · Kafe · Ziyaret edildi · Sakin · Kahvaltı');

  const again = await archive(t, { vault, settings: { 'placesvault:hidden-columns': '["reviews","tags","map"]' } });
  open(again);
  assert.deepEqual(headers(again), ['', 'Yer', 'Puan', 'Ziyaret', 'Google kategorisi', 'Google Haritalar']);
  assert.equal(again.$('columns-summary').textContent, 'Sütunlar · 2 gizli');
  again.action('show-columns');
  assert.equal(again.$('columns-summary').textContent, 'Sütunlar');
  assert.equal(again.window.localStorage.getItem('placesvault:hidden-columns'), '[]');
  assert.equal(headers(again).length, 8);

  for (const saved of ['{broken', '{"rating":true}']) {
    const odd = await archive(t, { vault, settings: { 'placesvault:hidden-columns': saved } });
    open(odd);
    assert.equal(headers(odd).length, 8, `${saved} shows every column`);
  }
  // A page that cannot save settings still changes its columns for as long as it stays open.
  const file = await archive(t, { vault, url: 'file:///Users/example/PlacesVault.html' });
  file.$('columns-options').querySelector('input[value="type"]').click();
  assert.equal(file.$('columns-summary').textContent, 'Sütunlar · 1 gizli');
  file.action('show-columns');
  assert.equal(file.$('columns-summary').textContent, 'Sütunlar');
});

test('the source lists section folds away and stays folded on the next visit', async t => {
  const vault = { places: [makePlace({ name: 'Zeytin', lists: ['Madrid'] })], categories: [] };
  const app = await archive(t, { vault });
  const { $, action, window } = app;
  assert.equal($('list-nav').hidden, false);
  assert.equal($('list-toggle').getAttribute('aria-expanded'), 'true');
  action('toggle-lists');
  assert.equal($('list-nav').hidden, true);
  assert.equal($('list-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(window.localStorage.getItem('placesvault:lists-collapsed'), '1');
  action('toggle-lists');
  assert.equal($('list-nav').hidden, false);
  assert.equal(window.localStorage.getItem('placesvault:lists-collapsed'), '');

  const again = await archive(t, { vault, settings: { 'placesvault:lists-collapsed': '1' } });
  assert.equal(again.$('list-nav').hidden, true);
  assert.equal(again.$('list-toggle').getAttribute('aria-expanded'), 'false');

  // A page without saved settings still folds the section for as long as it stays open.
  const file = await archive(t, { vault, url: 'file:///Users/example/PlacesVault.html' });
  file.action('toggle-lists');
  assert.equal(file.$('list-nav').hidden, true);
});
