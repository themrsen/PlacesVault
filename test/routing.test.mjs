import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { archive, map } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const places = () => [
  makePlace({ name: 'Luna Café', city: 'Madrid', category: 'Kafeler', lists: ['Weekend'], rating: '4.6', mapsUrl: map(1), latitude: 40, longitude: -3 }),
  makePlace({ name: 'Sol Café', city: 'Lisboa', category: 'Kafeler', lists: ['Weekend'], rating: '4.2', mapsUrl: map(2), latitude: 40.01, longitude: -3 }),
  makePlace({ name: 'Garden', city: 'Madrid', lists: ['Parks'], mapsUrl: map(3), category: 'Parklar ve Doğa', categoryNew: true }),
  ...Array.from({ length: 25 }, (_, index) => makePlace({ name: `Spot ${index + 1}`, lists: ['Many'], mapsUrl: map(10 + index) })),
];
const vault = () => ({ places: places(), categories: ['Kafeler', 'Parklar ve Doğa'] });
const base = 'https://placesvault.test/';

test('an address opens its view with the same search, filters, sorting and page', async t => {
  const app = await archive(t, { vault: vault(), url: `${base}#/kategori/Kafeler?q=caf%C3%A9&sehir=madrid&sirala=rating` });
  const { $, visibleRows } = app;
  assert.equal($('view-title').textContent, 'Kafeler');
  assert.equal($('search').value, 'café');
  assert.equal($('city-summary').textContent, 'Madrid');
  assert.equal($('sort').value, 'rating');
  assert.deepEqual(visibleRows().map(row => row.querySelector('strong').textContent), ['Luna Café']);
  assert.equal(app.window.location.hash, '#/kategori/Kafeler?q=caf%C3%A9&sehir=madrid&sirala=rating');
});

test('several cities can be chosen from the address, and unknown ones are dropped', async t => {
  const placed = [
    makePlace({ name: 'Luna Café', city: 'Madrid', mapsUrl: map(1) }),
    makePlace({ name: 'Garden', city: 'Toledo', mapsUrl: map(2) }),
    makePlace({ name: 'Old mill', city: 'Sevilla', mapsUrl: map(3) }),
  ];
  const app = await archive(t, { vault: { places: placed, categories: [] }, url: `${base}#/?sehir=madrid&sehir=sevilla&sehir=yok&sehir=` });
  assert.deepEqual(app.visibleRows().map(row => row.querySelector('strong').textContent), ['Luna Café', 'Old mill']);
  assert.equal(app.$('city-summary').textContent, '2 şehir');
  assert.equal(app.$('filter-count').textContent, '1');
  assert.equal(app.$('filter-options').hidden, false, 'A view that opens with filters on shows them');
  assert.equal(app.window.location.hash, '#/?sehir=madrid&sehir=sevilla');
});

test('views and pages read from the address cover lists, automatic categories, uncategorized places and nearby places', async t => {
  for (const [hash, title, check] of [
    ['#/liste/Many?sayfa=2', 'Many', app => assert.equal(app.$('page-count').textContent, '2 / 2')],
    ['#/otomatik', 'Otomatik atananlar', app => assert.equal(app.visibleRows().length, 1)],
    ['#/kategorisiz?degerlendirme=1', 'Kategorisiz', app => assert.equal(app.$('reviewed-only').checked, false, 'A filter without matching places is dropped')],
    ['#/kategori/Parklar%20ve%20Do%C4%9Fa?otomatik=1', 'Parklar ve Doğa', app => assert.equal(app.$('show-new-only').checked, true)],
    ['#/yakin/PLACE?yaricap=20', 'Luna Café çevresi', app => {
      assert.equal(app.$('nearby-radius').querySelector('input:checked').value, '20');
      assert.equal(app.$('breadcrumb').hidden, false, 'A nearby view leads back to the whole archive');
      assert.equal(app.$('sort').value, 'distance');
    }],
    ['#/yakin/PLACE?yaricap=7', 'Luna Café çevresi', app => assert.equal(app.$('nearby-radius').querySelector('input:checked').value, '5')],
    ['#/yakin/missing', 'Tüm yerler', () => {}],
    ['#/kategori/%E0%A4%A', 'Tüm yerler', () => {}],
    ['#/kategori/Unknown', 'Tüm yerler', app => assert.equal(app.window.location.hash, '', 'An unknown view must not stay in the address')],
    ['#/kategori/Kafeler?sirala=nonsense&sayfa=x', 'Kafeler', app => assert.equal(app.$('sort').value, 'name')],
  ]) await t.test(hash, async t => {
    const data = vault();
    const app = await archive(t, { vault: data, url: `${base}${hash.replace('PLACE', data.places[0].id)}` });
    assert.equal(app.$('view-title').textContent, title);
    check(app);
  });
});

test('changing views adds browser history entries while filters replace the current one', async t => {
  const app = await archive(t, { vault: vault() });
  const { $, window, input } = app;
  assert.equal(window.location.hash, '');
  [...$('list-nav').querySelectorAll('.nav-item')].find(item => /Weekend/.test(item.textContent)).click();
  assert.equal(window.location.hash, '#/liste/Weekend');
  const length = window.history.length;
  input('search', 'luna', 'input');
  input('sort', 'rating');
  assert.equal(window.location.hash, '#/liste/Weekend?q=luna&sirala=rating');
  assert.equal(window.history.length, length, 'Filters must not add history entries');
  window.history.back();
  await until(() => $('view-title').textContent === 'Tüm yerler', 'The back button did not return to the previous view');
  assert.equal($('search').value, '');
  window.history.forward();
  await until(() => $('view-title').textContent === 'Weekend', 'The forward button did not reopen the view');
  assert.equal($('search').value, 'luna');
  app.action('open-history');
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  assert.equal($('view-title').textContent, 'Weekend', 'The history dialog address is not a view');
  app.close('history-dialog');
  assert.equal(window.location.hash, '#/liste/Weekend?q=luna&sirala=rating');
  app.document.querySelector(`[data-action="edit-place"]`).click();
  app.action('place-nearby');
  assert.match(window.location.hash, /^#\/yakin\/[^?]+$/);
  app.$('nearby-radius').querySelector('input[value="50"]').click();
  assert.match(window.location.hash, /\?yaricap=50$/);
});
