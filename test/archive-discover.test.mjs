import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archive, csv } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';
import { makePlace } from '../src/places.mjs';
import { localPlanTime } from '../src/plan.mjs';
import { qrcode } from '../vendor/qrcode-generator/qrcode.mjs';

const now = Date.now();
const day = 86400000;
const seed = [
  makePlace({ name: 'Sample lunch', category: 'Restoranlar', city: 'Madrid', country: 'ES', latitude: 40.41, longitude: -3.70, lists: ['A', 'B'], visitStatus: 'planned', rating: '4.8' }),
  makePlace({ name: 'Sample cafe', category: 'Kafeler', city: 'Madrid', country: 'ES', latitude: 40.412, longitude: -3.70, savedAt: now - 100 * day }),
  makePlace({ name: 'Sample park', category: 'Parklar ve Doğa', city: 'Madrid', country: 'ES', latitude: 40.413, longitude: -3.70, savedAt: now - day }),
  makePlace({ name: 'Sample bakery', category: 'Fırınlar ve Tatlıcılar', city: 'Madrid', country: 'ES', latitude: 40.412, longitude: -3.70 }),
  makePlace({ name: 'Sample shop', category: 'Alışveriş', city: 'Madrid', country: 'ES', latitude: 40.415, longitude: -3.70, savedAt: now - 3 * day, lists: ['A', 'B'] }),
  makePlace({ name: 'Sample museum', category: 'Müzeler ve Sanat', city: 'Madrid', country: 'ES', latitude: 40.416, longitude: -3.70 }),
  makePlace({ name: 'Another city', category: 'Restoranlar', city: 'Athens', country: 'GR' }),
  makePlace({ name: 'Closed', category: 'Restoranlar', city: 'Madrid', country: 'ES', sourceStatus: 'closed_permanently' }),
  makePlace({ name: 'Visited', category: 'Restoranlar', city: 'Madrid', country: 'ES', visitStatus: 'visited' }),
  makePlace({ name: 'Unspecified', mapsUrl: 'https://www.google.com/maps?cid=999' }),
];
const vault = { places: seed, categories: [...new Set(seed.map(p => p.category).filter(Boolean))] };
const recentKey = 'placesvault:recent-suggestions';

test('discovery has a scoped route, relevant suggestions, a local two-stop plan and meaningful stats', async t => {
  const app = await archive(t, { vault, settings: { [recentKey]: JSON.stringify([null, 'missing-id']) } });
  const { $, document, action, input, window } = app;
  document.querySelector('[data-view="discover"]').click();
  assert.equal($('view-title').textContent, 'Sana özel');
  assert.equal($('discover').hidden, false);
  assert.equal($('collection').hidden, true);
  assert.ok(window.location.hash.startsWith('#/kesfet?'));
  const cards = () => [...$('discover-picks').querySelectorAll('article')];
  const names = () => cards().map(card => card.querySelector('h3').textContent);
  assert.ok($('discover-area').selectedOptions[0].textContent.includes('Madrid'));
  assert.equal(cards().length, 3);
  assert.equal(cards()[0].querySelector('h3').textContent, 'Sample lunch');
  assert.equal(cards()[1].querySelector('h3').textContent, 'Sample cafe');
  assert.equal($('discover-category-list').children.length, 3);
  assert.ok($('discover-dates').textContent.includes('5 yerin kayıt tarihi bilinmiyor'));
  assert.ok($('discover-pair').textContent.includes('Sample lunch'));
  assert.ok($('discover-pair').querySelector('a').href.includes('travelmode=walking'));
  const before = names();
  action('discover-next');
  assert.ok(names().every(name => !before.includes(name)));
  assert.ok(JSON.parse(window.localStorage.getItem(recentKey)).includes(seed[0].id));
  input('discover-interest', 'food');
  assert.deepEqual(names(), ['Sample lunch']);
  assert.equal($('discover-next').hidden, true);
  assert.ok($('discover-pair').textContent.includes('Sample cafe'));
  input('discover-interest', 'coffee');
  assert.equal(cards().length, 2);
  input('discover-interest', 'explore');
  assert.equal(cards().length, 2);
  const athens = [...$('discover-area').options].find(option => option.textContent.includes('Athens')).value;
  input('discover-area', athens);
  assert.equal(cards().length, 0);
  assert.match($('discover-status').textContent, /uygun öneri yok/);
  assert.match($('discover-pair').textContent, /yakın uygun iki kayıt bulunamadı/);
  input('discover-interest', 'all');
  assert.deepEqual(names(), ['Another city']);
  action('open-plan', $('discover-picks'));
  assert.equal($('plan-map-label').textContent, 'Google Haritalar’da ara');
  app.close('plan-dialog');
  const route = window.location.hash;
  action('home');
  assert.equal($('discover').hidden, true);
  window.history.pushState(null, '', route);
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  assert.deepEqual(names(), ['Another city']);
  const unknown = [...$('discover-area').options].find(option => option.textContent.includes('Şehir belirtilmemiş')).value;
  input('discover-area', unknown);
  assert.deepEqual(names(), ['Unspecified']);
  assert.equal($('discover-categories').hidden, true);
  input('discover-area', 'all');
  assert.equal($('discover-categories').hidden, false);
  assert.equal($('discover-next').hidden, false);
  window.history.pushState(null, '', '#/kesfet?bolge=missing&ilgi=unexpected');
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  assert.equal($('discover-interest').value, 'all');
  assert.ok($('discover-area').selectedOptions[0].textContent.includes('Madrid'));
});

test('discovery keeps eligible cards across archive updates and replaces stale or removed suggestions', async t => {
  const app = await archive(t, { vault, url: 'https://placesvault.test/#/kesfet' });
  const { $, storage, flush } = app;
  const shown = () => [...$('discover-picks').querySelectorAll('[data-action="edit-place"]')].map(button => button.dataset.id);
  const original = shown();
  await storage.update(current => ({ places: current.places.map(place => place.id === original[0] ? { ...place, note: 'New note' } : place) }));
  await flush();
  assert.deepEqual(shown(), original);
  await storage.update(current => ({ places: current.places.map(place => place.id === original[0] ? { ...place, visitStatus: 'visited' } : place) }));
  await flush();
  assert.equal(shown().length, 3);
  assert.ok(!shown().includes(original[0]));
  await storage.update(current => ({ places: current.places.filter(place => place.id === seed[1].id) }));
  await flush();
  assert.deepEqual(shown(), [seed[1].id]);
});

test('planning a suggested pair creates a local QR and a valid downloadable calendar event', async t => {
  const app = await archive(t, { vault, url: 'https://placesvault.test/#/kesfet' });
  const { $, action, input, submit, close, downloads, window } = app;
  action('open-plan', $('discover-pair'));
  assert.equal($('plan-dialog').open, true);
  assert.equal($('plan-duration').value, '120');
  assert.match($('plan-qr').src, /^data:image\/gif;base64,/);
  assert.equal($('plan-qr-error').hidden, true);
  assert.match($('plan-map').href, /\/maps\/dir\//);
  assert.ok($('plan-zone').textContent.includes('Cihaz saat dilimi'));
  input('plan-time', '', 'input');
  submit('plan-form');
  assert.equal($('plan-time').getAttribute('aria-invalid'), 'true');
  input('plan-time', localPlanTime(new Date(Date.now() - day)), 'input');
  submit('plan-form');
  assert.match($('plan-status').textContent, /gelecekte/);
  const start = new Date(Date.now() + 2 * day);
  input('plan-time', localPlanTime(start), 'input');
  input('plan-duration', '');
  submit('plan-form');
  assert.match($('plan-status').textContent, /süre seç/);
  input('plan-duration', '120');
  const create = URL.createObjectURL;
  URL.createObjectURL = () => { throw new Error('Download unavailable'); };
  try { submit('plan-form'); assert.match($('plan-status').textContent, /indirilemedi/); } finally { URL.createObjectURL = create; }
  submit('plan-form');
  assert.equal(downloads.length, 1);
  assert.match(downloads[0].file, /\.ics$/);
  const content = (await downloads[0].blob.text()).replaceAll('\r\n ', '');
  assert.match(content, /BEGIN:VEVENT/);
  assert.ok(content.includes($('plan-map').href));
  assert.match($('plan-status').textContent, /dosyan hazır/);
  close('plan-dialog');
  assert.equal($('plan-qr').hasAttribute('src'), false);
  submit('plan-form');
  assert.equal(downloads.length, 1);
  const missing = window.document.createElement('button');
  missing.dataset.action = 'open-plan';
  missing.dataset.id = 'deleted-in-another-tab';
  window.document.body.append(missing);
  missing.click();
  assert.equal($('plan-dialog').open, false);
  missing.dataset.id = seed[0].id;
  missing.dataset.second = seed[6].id;
  missing.click();
  assert.equal($('plan-dialog').open, false);
});

test('the place editor offers a plan for saved places, respects unsaved edits and returns to the editor', async t => {
  const app = await archive(t, { vault });
  const { $, document, action, answer, close } = app;
  document.querySelector(`[data-action="edit-place"][data-id="${seed[0].id}"]`).click();
  const name = $('place-form').elements.namedItem('name');
  name.value = 'Unsaved name';
  action('place-plan');
  assert.equal($('confirm-dialog').open, true);
  await answer(false);
  assert.equal($('place-dialog').open, true);
  action('place-plan');
  await answer(true);
  assert.equal($('plan-dialog').open, true);
  assert.equal($('plan-duration').value, '60');
  assert.equal($('plan-places').textContent, seed[0].name);
  assert.equal($('plan-dialog').querySelector('[data-action="dialog-return"]').hidden, false);
  action('dialog-return', $('plan-dialog'));
  assert.equal($('place-dialog').open, true);
  assert.equal(name.value, seed[0].name);
  close('place-dialog');

  document.querySelector(`[data-action="edit-place"][data-id="${seed[0].id}"]`).click();
  action('place-nearby');
  assert.equal($('nearby-match').hidden, false);
  assert.match($('nearby-match').textContent, /Sample cafe/);
  assert.match($('places-body').firstElementChild.textContent, /Sample bakery/);
  action('open-plan', $('nearby-match'));
  assert.equal($('plan-dialog').open, true);
  close('plan-dialog');

  // An encoder failure leaves the normal Maps link usable.
  const convert = qrcode.stringToBytes;
  qrcode.stringToBytes = () => { throw new Error('QR unavailable'); };
  try {
    document.querySelector('[data-view="discover"]').click();
    action('open-plan', $('discover-picks'));
    assert.equal($('plan-qr').hidden, true);
    assert.equal($('plan-qr-error').hidden, false);
    assert.ok($('plan-map').href.startsWith('https://www.google.com/maps'));
  } finally { qrcode.stringToBytes = convert; }
});

test('empty discovery has import and sample entry points, with no writes to the real archive from the sample', async t => {
  const app = await archive(t, { settings: { [recentKey]: 'invalid json' } });
  const { $, document, action, close, window, storage } = app;
  document.querySelector('[data-view="discover"]').click();
  assert.equal($('discover-empty').hidden, false);
  action('import', $('discover-empty'));
  assert.equal($('import-dialog').open, true);
  close('import-dialog');
  action('discover-demo');
  assert.equal($('discover-content').hidden, false);
  assert.equal($('demo-banner').hidden, false);
  assert.ok($('discover-picks').children.length);
  assert.ok($('discover-pair').querySelector('a'));
  assert.equal(window.localStorage.getItem(recentKey), 'invalid json');
  assert.equal((await storage.read()).places.length, 0);
  action('exit-demo');
  assert.equal($('welcome').hidden, false);
  assert.equal($('discover').hidden, true);
});

test('blocked recommendation history storage still allows the current page to make suggestions', async t => {
  const app = await archive(t, { settings: { [recentKey]: '{}' } });
  const { $, document, upload, window } = app;
  const prototype = Object.getPrototypeOf(window.localStorage);
  const setItem = prototype.setItem;
  prototype.setItem = function (key, value) {
    if (key === recentKey) throw new Error('Storage unavailable');
    return setItem.call(this, key, value);
  };
  t.after(() => { prototype.setItem = setItem; });
  upload([csv('Name,Country\nExample,Spain')]);
  await until(() => $('places-body').children.length === 1);
  document.querySelector('[data-view="discover"]').click();
  assert.equal($('discover-picks').children.length, 1);
  assert.equal($('discover-area').value, 'all');
});
