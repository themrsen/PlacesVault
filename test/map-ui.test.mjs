import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { archive, map } from './helpers/archive.mjs';
import { setGlobals, until } from './helpers/environment.mjs';
import { fakeBounds, fakeMapLibrary, fakeMapNetwork, useMapRuntime } from './helpers/fake-map.mjs';

const consentKey = 'placesvault:map-consent';
const cafe = makePlace({ name: 'Mavi Kafe', mapsUrl: map(1), category: 'Kafeler', rating: '4.5', reviewCount: '120',
  address: 'Limon Sokak 3, Madrid', latitude: 40.42, longitude: -3.7 });
const park = makePlace({ name: 'Çınar Parkı', latitude: 40.41, longitude: -3.69 });
const bookshop = makePlace({ name: 'Pasaj Kitapçısı', mapsUrl: map(3), latitude: 41.03, longitude: 28.97 });
const booksellers = makePlace({ name: 'Pasaj Sahafı', mapsUrl: map(4), latitude: 41.03, longitude: 28.97 });
const unplaced = makePlace({ name: 'Konumsuz Lokanta', mapsUrl: map(5) });
const vault = { places: [cafe, park, bookshop, booksellers, unplaced], categories: ['Kafeler'] };

// The page's style sheets must come from the page's own window, which the archive helper makes later.
function mapPage(t, library, network = fakeMapNetwork()) {
  const imported = [];
  setGlobals(t, { CSSStyleSheet: function CSSStyleSheet() { return new globalThis.window.CSSStyleSheet(); } });
  useMapRuntime(t, { fetchFile: network.fetchFile, importModule: async url => { imported.push(url); return library; } });
  return imported;
}

const feature = place => ({ properties: { id: place.id }, geometry: { coordinates: [place.longitude, place.latitude] } });

test('the map asks first, then shows the view’s places with cards and follows searches', async t => {
  const library = fakeMapLibrary();
  const imported = mapPage(t, library);
  const app = await archive(t, { vault });
  const { $, action, input, close, document } = app;
  assert.equal($('map-area').hidden, true);
  assert.equal($('show-list').getAttribute('aria-pressed'), 'true');

  action('show-map');
  assert.equal($('show-map').getAttribute('aria-pressed'), 'true');
  assert.equal($('rows-area').hidden, true);
  assert.equal($('map-area').hidden, false);
  assert.equal($('map-consent').hidden, false);
  assert.equal($('map-consent-cdn').hidden, false, 'The single file says it fetches MapLibre');
  assert.match($('map-consent-memory').textContent, /bu tarayıcıda hatırlanır/);
  assert.deepEqual([$('map-status').hidden, $('map-canvas').hidden, $('map-footer').hidden], [true, true, true]);
  assert.equal(library.maps.length, 0, 'Nothing loads before the person agrees');
  assert.match(app.window.location.hash, /gorunum=harita/);

  action('allow-map', $('map-consent'));
  assert.equal(app.window.localStorage.getItem(consentKey), '1');
  assert.equal($('map-status-text').textContent, 'Harita yükleniyor…');
  assert.equal($('map-canvas').hidden, false);
  await until(() => !$('map-footer').hidden, 'The map did not open');
  assert.equal(imported.length, 1);
  assert.equal(document.adoptedStyleSheets.length, 1);
  const [view] = library.maps;
  assert.equal(view.options.container, $('map-canvas'));
  assert.equal($('map-status').hidden, true);
  assert.equal($('map-count').textContent, 'Haritada 4 yer · 1 yerin konumu yok');
  assert.equal(view.resized, 1);
  await view.fire('load');
  assert.equal(view.getSource('places').data.features.length, 4);

  await view.fire('click', 'place-points', { features: [feature(cafe)] });
  const card = $('map-canvas').querySelector('.map-card');
  assert.deepEqual([...card.children].map(child => child.textContent), ['Mavi Kafe', '☕Kafeler', '★ 4,5 · 120 yorum', 'Limon Sokak 3, Madrid', 'AyrıntılarGoogle Haritalar’da aç']);
  assert.equal(card.querySelector('a').href, map(1));
  assert.equal(card.querySelector('a').rel, 'noopener noreferrer');
  action('edit-place', card);
  assert.equal($('place-dialog').open, true);
  assert.equal($('place-form').elements.name.value, 'Mavi Kafe');
  close('place-dialog');

  // A place with no category, score or address shows only its name and the way to Google Maps.
  await view.fire('click', 'place-points', { features: [feature(park)] });
  const plain = $('map-canvas').querySelector('.map-card');
  assert.deepEqual([...plain.children].map(child => child.textContent), ['Çınar Parkı', 'Kategorisiz', 'AyrıntılarGoogle Haritalar’da konumu göster']);

  await view.fire('click', 'place-points', { features: [feature(bookshop), feature(booksellers)] });
  const shared = $('map-canvas').querySelector('.map-card');
  assert.equal(shared.querySelector('.map-card-title').textContent, 'Burada 2 yer var');
  assert.deepEqual([...shared.querySelectorAll('.map-card-place')].map(button => button.textContent), ['Pasaj Kitapçısı', 'Pasaj Sahafı']);
  shared.querySelectorAll('.map-card-place')[1].click();
  assert.equal($('place-form').elements.name.value, 'Pasaj Sahafı');
  close('place-dialog');
  await view.fire('click', 'place-points', { features: [{ properties: { id: 'gone' }, geometry: { coordinates: [0, 0] } }] });
  assert.equal($('map-canvas').querySelector('.map-card').textContent, 'Bu yer artık bu görünümde yok');

  // A search narrows the map as it narrows the list.
  input('search', 'pasaj', 'input');
  assert.equal($('map-count').textContent, 'Haritada 2 yer');
  assert.equal(view.getSource('places').data.features.length, 2);
  assert.equal(view.fits.length, 2);
  input('search', 'lokanta', 'input');
  assert.equal($('map-status-text').textContent, 'Bu görünümdeki yerlerin konumu kayıtlı değil, bu yüzden haritada gösterilemiyor.');
  assert.equal($('map-count').textContent, 'Haritada 0 yer · 1 yerin konumu yok');
  input('search', 'yok böyle bir yer', 'input');
  assert.equal($('map-area').hidden, true);
  assert.equal($('no-results').hidden, false);
  input('search', '', 'input');
  assert.equal(view.resized, 2, 'A map that was hidden measures its box again');

  // On a category page the column choice belongs to the list, so the map hides it.
  app.document.querySelector('#category-nav [data-name="Kafeler"]').click();
  assert.equal($('columns-field').hidden, true);
  assert.equal($('map-count').textContent, 'Haritada 1 yer');
  action('show-list');
  assert.equal($('columns-field').hidden, false);
  action('home');
  action('show-map');
  assert.equal(view.resized, 3);
  action('show-list');
  assert.deepEqual([$('rows-area').hidden, $('map-area').hidden], [false, true]);
  assert.doesNotMatch(app.window.location.hash, /gorunum/);
  action('show-map');
  assert.equal(view.resized, 4);

  action('forget-map');
  assert.equal(view.removed, true);
  assert.equal(app.window.localStorage.getItem(consentKey), null);
  assert.deepEqual([$('map-consent').hidden, $('map-canvas').hidden, $('map-footer').hidden], [false, true, true]);
  assert.equal(document.activeElement, $('map-consent').querySelector('[data-action="allow-map"]'));
  action('allow-map', $('map-consent'));
  await until(() => !$('map-footer').hidden, 'The map did not open again');
  assert.equal(library.maps.length, 2);
  assert.equal(imported.length, 1, 'MapLibre loads once per page');
});

test('a remembered agreement opens the map from the address, and a failed start can be tried again', async t => {
  const library = fakeMapLibrary();
  let answers = { 'maplibre-gl.mjs': new Error('test connection lost') };
  const imported = mapPage(t, library, { fetchFile: (url, options) => fakeMapNetwork(answers).fetchFile(url, options) });
  const app = await archive(t, { vault, url: 'https://placesvault.test/#/?gorunum=harita', settings: { [consentKey]: '1' } });
  const { $, action } = app;
  assert.equal($('map-consent').hidden, true);
  await until(() => !$('map-retry').hidden, 'The failed start was not reported');
  assert.equal($('map-status-text').textContent, 'Harita yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.');
  assert.deepEqual([$('map-canvas').hidden, $('map-footer').hidden], [true, true]);
  assert.equal(imported.length, 0);

  // MapLibre loads now, but the map style still does not.
  answers = { '/positron': { ok: false, status: 503 } };
  action('allow-map', $('map-status'));
  assert.equal($('map-status-text').textContent, 'Harita yükleniyor…');
  await until(() => !$('map-retry').hidden, 'The style failure was not reported');
  assert.equal(imported.length, 1);

  answers = {};
  action('allow-map', $('map-status'));
  await until(() => !$('map-footer').hidden, 'The map did not open');
  assert.equal(imported.length, 1, 'A loaded MapLibre is not fetched again');
  assert.equal(library.maps.length, 1);
});

test('the extension runs MapLibre from its own folder, and a browser without storage keeps the agreement for the visit', async t => {
  const library = fakeMapLibrary();
  const imported = mapPage(t, library);
  const app = await archive(t, { vault, url: 'chrome-extension://fixture/extension/archive.html' });
  const { $, action, document } = app;
  assert.equal($('map-consent-cdn').hidden, true);
  assert.equal($('map-consent-memory').textContent, 'Bu onay sayfa açık kaldığı sürece geçerli.');
  action('show-map');
  action('allow-map', $('map-consent'));
  await until(() => !$('map-footer').hidden, 'The map did not open');
  assert.deepEqual(imported, ['chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl.mjs']);
  assert.equal(library.workerUrl, 'chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl-worker.mjs');
  assert.equal(document.head.querySelector('link[href$="maplibre-gl.css"]').href, 'chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl.css');
  action('forget-map');
  assert.equal($('map-consent').hidden, false);
});

test('“Bu alanda ara” narrows the list and the map to the area on screen, stays in the address and is cleared', async t => {
  const library = fakeMapLibrary();
  mapPage(t, library);
  const app = await archive(t, { vault, url: 'https://placesvault.test/#/?gorunum=harita', settings: { [consentKey]: '1' } });
  const { $, action, window, visibleRows, document } = app;
  await until(() => !$('map-footer').hidden, 'The map did not open');
  const [view] = library.maps;
  await view.fire('load');
  assert.equal($('search-area').hidden, true, 'Nothing to search before the map moves');
  view.bounds = fakeBounds(-3.8, 40.3, -3.6, 40.5);
  await view.fire('moveend', null, { originalEvent: {} });
  assert.equal($('search-area').hidden, false);
  const fits = view.fits.length;
  action('search-area');
  assert.equal($('search-area').hidden, true);
  assert.equal($('area-bar').hidden, false);
  assert.equal($('map-count').textContent, 'Bu alanda 2 yer');
  assert.equal(view.fits.length, fits, 'The map jumped away from the area');
  assert.match(window.location.hash, /alan=-3\.8%2C40\.3%2C-3\.6%2C40\.5/);
  action('show-list');
  assert.equal(visibleRows().length, 2);
  assert.equal($('area-bar').hidden, false, 'The list says it is narrowed');

  // An empty area keeps the map, so the person can move it and search again.
  action('show-map');
  view.bounds = fakeBounds(100, 0, 101, 1);
  await view.fire('moveend', null, { originalEvent: {} });
  action('search-area');
  assert.deepEqual([$('map-area').hidden, $('no-results').hidden, $('map-status').hidden], [false, true, true]);
  assert.equal($('map-count').textContent, 'Bu alanda kayıtlı yer yok');
  action('show-list');
  assert.equal($('no-results').hidden, false);
  action('show-map');
  // Moving the map to show the whole world offers no area.
  view.bounds = fakeBounds(-200, -80, 200, 80);
  await view.fire('moveend', null, { originalEvent: {} });
  assert.equal($('search-area').hidden, true);

  action('clear-area', $('area-bar'));
  assert.equal($('area-bar').hidden, true);
  assert.equal($('map-count').textContent, 'Haritada 4 yer · 1 yerin konumu yok');
  assert.doesNotMatch(window.location.hash, /alan=/);

  // The address brings the area back; a damaged one and a change of view leave it out.
  window.location.hash = '#/?gorunum=harita&alan=-3.8,40.3,-3.6,40.5';
  await until(() => !$('area-bar').hidden, 'The address did not bring the area back');
  assert.equal($('map-count').textContent, 'Bu alanda 2 yer');
  document.querySelector('#category-nav [data-name="Kafeler"]').click();
  assert.equal($('area-bar').hidden, true);
  window.location.hash = '#/?gorunum=harita&alan=1,2,x,4';
  await until(() => $('map-count').textContent === 'Haritada 4 yer · 1 yerin konumu yok', 'A damaged area was used');
  assert.equal($('area-bar').hidden, true);
});
