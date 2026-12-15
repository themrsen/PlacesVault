import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directMapLink, emptyVault, exportCsv, exportGpx, googlePlaceKeys, makePlace, mapsLink,
  matchesSearch, mergePlace, newId, parseCsv, parseJson, ratingValue, reviewCountValue, safeLink } from '../src/places.mjs';
import { fileImportInfo, importStatus, mergeImportHistory, recordImport } from '../src/history.mjs';
import { setGlobals } from './helpers/environment.mjs';

test('all latitude and longitude limit partitions require both coordinates to be valid', () => {
  const latitudes = [-90.00001, -90, -89.99999, 0, 89.99999, 90, 90.00001, '', 'not a number', '4e1'];
  const longitudes = [-180.00001, -180, -179.99999, 0, 179.99999, 180, 180.00001, null];
  for (const latitude of latitudes) for (const longitude of longitudes) {
    const place = makePlace({ name: 'Point', latitude, longitude });
    const valid = latitude !== '' && longitude !== null && Math.abs(Number(latitude)) <= 90 && Math.abs(longitude) <= 180;
    assert.deepEqual([place.latitude, place.longitude], valid ? [Number(latitude), longitude] : [null, null], `${latitude}, ${longitude}`);
  }
  assert.equal(makePlace({ address: 'Example address' }).name, 'Example address');
  assert.equal(makePlace({ latitude: 0, longitude: 0 }).name, '0, 0');
  assert.equal(makePlace({ mapsUrl: 'https://maps.google.com/' }).name, 'Adsız yer');
  assert.equal(makePlace({ rating: 4.7 }), null);
  assert.equal(makePlace({ name: 'Fallback', latitude: 91, longitude: 4 }).latitude, null);
});

test('numeric validators distinguish missing values, boundary points, locale grouping, and unsafe integers', () => {
  for (const [value, expected] of [['', null], ['0.999', null], [1, 1], ['1,001', 1.001], [4.999, 4.999], [5, 5], ['5.001', null], ['4.8 stars', null]]) {
    assert.equal(ratingValue(value), expected, String(value));
  }
  for (const [value, expected] of [['', null], [-1, null], [0, 0], [1, 1], ['4.340', 4340], ['2 821', 2821],
    ['4.34', null], ['1,000,000', 1000000], [String(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER], ['9007199254740992', null]]) {
    assert.equal(reviewCountValue(value), expected, String(value));
  }
});

test('Maps identity decisions distinguish verified links, coordinates, and similar external URLs', () => {
  const forms = [
    ['https://www.google.com/?ludocid=7', 'cid:7'], ['https://www.google.com/maps?ftid=0x9%3a0x7', 'cid:7'],
    ['https://google.com/?q=place_id%3AChIFixture', 'google:ChIFixture'],
    ['https://www.google.com/maps/search/?place_id=ChIFixture', 'google:ChIFixture'],
    ['https://www.google.com/maps/place/Cafe/data=!19sChIFixture', 'google:ChIFixture'],
    ['https://maps.app.goo.gl/example/', 'short:maps.app.goo.gl/example'],
    ['https://goo.gl/maps/example', 'short:goo.gl/maps/example'],
    ['https://share.google/example', 'short:share.google/example'],
    ['https://g.co/kgs/example', 'short:g.co/kgs/example'],
  ];
  for (const [url, key] of forms) {
    const place = makePlace({ name: 'Cafe', mapsUrl: url });
    assert.deepEqual(googlePlaceKeys(place), [key]);
    assert.equal(directMapLink(place), place.mapsUrl);
  }
  for (const url of ['https://google.com/about', 'https://www.google.com.example.test/maps', 'https://goo.gl/abc',
    'https://share.google/', 'https://g.co/other', 'https://maps.app.goo.gl@outside.test/token', 'javascript:void(0)']) {
    assert.equal(mapsLink(url), '', url);
  }
  assert.equal(safeLink('www.example.test'), 'https://www.example.test/');
  assert.equal(safeLink('ftp://example.test/'), '');
  const coordinates = makePlace({ name: 'Pin', mapsUrl: 'https://www.google.com/maps/search/90,-180' });
  assert.deepEqual([coordinates.latitude, coordinates.longitude], [90, -180]);
  assert.equal(googlePlaceKeys(makePlace({ name: 'Unknown', mapsUrl: 'https://www.google.com/maps/place/%FF/data=%E0' })).length, 0);
  assert.equal(directMapLink({ name: 'Unknown', identities: ['cid:1', 'cid:2'] }), '');
  assert.equal(directMapLink({ name: 'Cafe', identities: ['google:ChITest', 'google:ChIOther', 'cid:1'] }), 'https://www.google.com/maps?cid=1');
  assert.equal(googlePlaceKeys(makePlace({ name: 'Cafe', mapsUrl: 'https://www.google.com/maps?ftid=0x9:0x10000000000000000' })).length, 0);
});

test('CSV supports delimiter, row count, quote, encoding and map-only equivalence classes', () => {
  for (const delimiter of [',', ';', '\t']) {
    for (const count of [0, 1, 2, 31, 32, 33]) {
      const row = index => [`"Row ${index}\n""quoted"""`, '4.8', '0'].join(delimiter);
      const text = ['Name', 'Rating', 'Review count'].join(delimiter);
      const result = parseCsv(`\ufeff${[text, ...Array.from({ length: count }, (_, n) => row(n)), '', ' '].join('\r\n')}`, 'Test.csv');
      assert.equal(result.places.length, count);
      if (count) {
        assert.equal(result.places[0].name, 'Row 0\n"quoted"');
        assert.equal(result.places.at(-1).reviewCount, '0');
      }
    }
  }
  assert.equal(parseCsv('Name\nPark', 'Names.csv').places.length, 1);
  assert.equal(parseCsv('Name,Rating\nSummary\nName\tRating\tCity\nPark\t4.8\tMadrid', 'Test.csv').places[0].city, 'Madrid');
  assert.throws(() => parseCsv('Unknown\nRow', 'Test.csv'), /sütunları tanınmadı/);
  assert.throws(() => parseCsv('Name,Note\nPark,"unfinished', 'Test.csv'), /kapanmamış tırnak/);
  assert.throws(() => parseCsv('Name,Rating\nPark,4.7', 'Test.csv', { mapsOnly: true }), /Kaydedilenler CSV/);
  assert.equal(parseCsv('Title,URL,Note,Tags,Comment\nPage,https://example.test/,,,', 'Test.csv').filtered, 1);
  assert.equal(parseCsv('Title,URL,Note,Tags,Comment\nPage,https://share.google/example,,,', 'Test.csv', { mapsOnly: true }).filtered, 1);
  assert.equal(parseCsv('Name,PlacesVault details\nPark,invalid-json', 'Test.csv').places[0].name, 'Park');
});

test('GeoJSON and Takeout geometry preserve legitimate zero coordinates and resolve legacy review fields', () => {
  const plain = { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: { name: 'Origin', lists: ['Owned'] } };
  assert.equal(parseJson(JSON.stringify(plain), 'Plain.geojson').places[0].latitude, 0);
  assert.deepEqual(parseJson(JSON.stringify(plain), 'Plain.geojson').places[0].lists, ['Owned']);
  const legacy = { ...plain, properties: { Location: [{ 'Business Name': 'Old Name', Address: 'Street', 'Country Code': 'ES' }],
    'Google Maps URL': 'https://www.google.com/maps?cid=1', 'Star Rating': 2, 'Review Comment': 'Private review', Published: '2026-03-04' } };
  const reviewed = parseJson(JSON.stringify(legacy), 'Reviews.json', { reviews: true }).places[0];
  assert.equal(reviewed.latitude, null);
  assert.equal(reviewed.name, 'Old Name');
  assert.deepEqual(reviewed.myReview, { rating: 2, text: 'Private review', date: '2026-03-04' });
  const { Published, ...properties } = legacy.properties;
  assert.equal(parseJson(JSON.stringify({ ...legacy, properties, date: Published }), 'Reviews.json', { reviews: true }).places[0].myReview.date, Published);
  assert.equal(matchesSearch(reviewed, 'private review'), true);
  const withMissing = parseJson(JSON.stringify({ features: [null, { type: 'Feature', geometry: { type: 'Polygon' } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } }, { type: 'Feature', properties: { Title: 'Name only' } }] }),
  'Saved Places.json', { starred: true });
  assert.equal(withMissing.skipped, 2);
  assert.equal(withMissing.places[1].lists[0], 'Yıldızlı yerler');
  assert.throws(() => parseJson('{', 'Invalid.json'), /JSON dosyası okunamadı/);
  assert.throws(() => parseJson('null', 'Invalid.json'), /GeoJSON/);
  assert.equal(parseJson('{"format":"placesvault-v1","places":[null],"categories":null}', 'Backup.json').skipped, 1);
  assert.deepEqual(parseCsv(exportCsv([reviewed]), 'Export.csv').places[0].myReview, reviewed.myReview);
  assert.doesNotMatch(exportGpx([withMissing.places[0]]), /<link/);
});

test('merge paths retain owned data and explicit category dismissal across source refreshes', () => {
  const existing = makePlace({ name: 'Cafe Madrid', categorySuggestionDismissed: true,
    note: 'My note', sourceStatus: 'closed_temporarily', personalTags: ['Work'], lists: ['My list'] });
  const incoming = makePlace({ name: 'Cafe Madrid', category: 'Cafe', categoryNew: true, sourceStatus: 'operational',
    personalTags: ['work', 'Friends'], visitStatus: 'planned', sourceNotes: [{ list: 'My list', text: 'Meet there' }, { text: 'Open note' }] });
  const kept = mergePlace(existing, incoming);
  assert.deepEqual([kept.category, kept.note, kept.sourceStatus, kept.visitStatus], ['', 'My note', 'closed_temporarily', 'planned']);
  assert.deepEqual(kept.personalTags, ['Work', 'Friends']);
  assert.match(exportCsv([kept]), /Meet there\nOpen note/);
  assert.equal(matchesSearch(kept, 'madrid there'), true);
  assert.equal(matchesSearch(kept, 'madrid toledo'), false);
  const assigned = mergePlace(makePlace({ name: 'Cafe Madrid' }), incoming);
  assert.deepEqual([assigned.category, assigned.categoryNew], ['Cafe', true]);
  assert.equal(mergePlace(makePlace({ name: 'Cafe Madrid' }), existing).categorySuggestionDismissed, true);
  assert.equal(mergePlace(existing, incoming, { keys: ['fixture'], refreshGoogleDetails: true }).sourceStatus, 'operational');
  assert.equal(googlePlaceKeys({ identities: ['cid:42'] })[0], 'cid:42');
  const searchOnly = makePlace({ name: 'Cafe Madrid', mapsUrl: 'https://www.google.com/maps/search/Cafe' });
  assert.equal(mergePlace(searchOnly, incoming).mapsUrl, searchOnly.mapsUrl);
});

test('legacy browsers without randomUUID still produce unique valid archive IDs', t => {
  const original = globalThis.crypto;
  setGlobals(t, { crypto: { getRandomValues: data => original.getRandomValues(data) } });
  const result = Array.from({ length: 10 }, newId);
  assert.equal(new Set(result).size, result.length);
  for (const id of result) assert.match(id, /^[0-9a-f]{32}$/);
});

test('history decision table has defined precedence for rejection, partial reads, pending matches and complete counts', () => {
  const base = { source: 'maps', id: 'receipt-one', title: 'Weekend', date: 1765000000000, read: 1, expected: 1 };
  const cases = [
    [{ rejected: true, pending: 1, issues: 1 }, 'Sayı uyuşmadı'], [{ read: 2 }, 'Sayı uyuşmadı'],
    [{ issues: 1, pending: 1 }, 'Kısmi aktarma'], [{ limited: true }, 'Kısmi aktarma'], [{ skipped: 1 }, 'Kısmi aktarma'],
    [{ read: 0 }, 'Kısmi aktarma'], [{ pending: 1 }, 'Kontrol bekliyor'], [{ expected: null }, 'Okuma bitti'],
    [{ filtered: 1 }, 'Tamamlandı'],
  ];
  for (const [conditions, expected] of cases) assert.equal(importStatus({ ...base, ...conditions }), expected);
  const malformed = ['not-an-array', [{ ...base, id: 'bad' }, { ...base, source: 'unknown' }, { ...base, title: ' ' }]];
  assert.deepEqual(mergeImportHistory(...malformed), []);
  assert.deepEqual(mergeImportHistory([{ ...base, lists: [null, { name: 'No count' }, { name: 'Valid', read: 0 }],
    unseenIds: ['place-one', 'too', null, 'place-one'] }]).map(entry => [entry.lists, entry.unseenIds]),
  [[[{ name: 'Valid', read: 0 }], ['place-one']]]);
  const backup = recordImport(emptyVault(), emptyVault(), { ...base, observed: new Set(['missing']), date: undefined });
  assert.equal(backup.importHistory[0].coverage, undefined);
  const partial = recordImport({ ...emptyVault(), places: [makePlace({ id: 'existing-id', name: 'Garden' })] }, {},
    { ...base, read: undefined, observed: new Set(['existing-id']) });
  assert.equal(partial.importHistory[0].read, 0);
  assert.equal(partial.importHistory[0].coverage.total, 1);
  const reviews = fileImportInfo([], { places: [], takeout: { places: [], reviews: [{}] }, issues: [], skipped: 0 });
  assert.equal(reviews.source, 'takeout');
});
