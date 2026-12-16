import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appleMapsLink, directMapLink, distanceInKilometers, emptyVault, exportCsv, exportGeoJson, exportGpx, exportKml, googleLink, makePlace, mapsLink, mapTarget, mergeImport, mergePlace, parseCsv, parseJson, parseRatingLine, placeGapFields } from '../src/places.mjs';

test('conflicting Google places with the same backup ID survive merges and replay', () => {
  const place = makePlace({ id: 'backup-id', name: 'Cafe', mapsUrl: 'https://maps.google.com/?cid=1', note: 'First' });
  const other = makePlace({ id: place.id, name: 'Cafe', mapsUrl: 'https://maps.google.com/?cid=2', note: 'Second' });
  const vault = mergeImport(emptyVault(), [place, other], []);
  assert.deepEqual(vault.places.map(item => item.note), ['First', 'Second']);
  assert.equal(new Set(vault.places.map(item => item.id)).size, 2);
  assert.equal(mergeImport(vault, [place, other], []).added, 0);
});

test('pasting a public rating line produces validated editable values', () => {
  assert.deepEqual(parseRatingLine('4,7 ★ (2.621)'), { rating: '4.7', reviewCount: '2621' });
  assert.deepEqual(parseRatingLine('5.0 stars · 0 reviews'), { rating: '5', reviewCount: '0' });
  assert.equal(parseRatingLine('4,7 (12.61)'), null);
  assert.equal(parseRatingLine('4,7 ★ (2.621) · Café'), null);
  assert.equal(parseRatingLine('6,0 ★ (11)'), null);
});

test('unverified navigation links become source websites and route viewports do not become pins', () => {
  const place = makePlace({ name: 'Park', mapsUrl: 'https://example.org/park' });
  assert.equal(place.mapsUrl, '');
  assert.equal(place.website, 'https://example.org/park');
  assert.match(googleLink({ ...place, mapsUrl: place.website }), /^https:\/\/www\.google\.com\/maps\/search/);
  assert.equal(makePlace({ name: 'Park', latitude: '0x10', longitude: '4' }).latitude, null);
  assert.equal(makePlace({ name: 'Trip', mapsUrl: 'https://www.google.com/maps/dir/A/B/data=!3d39!4d3' }).latitude, null);
  assert.equal(makePlace({ name: 'Actual pin', mapsUrl: 'https://www.google.com/maps/place/A/data=!3d39!4d3' }).latitude, 39);
});

test('map actions use place identity or coordinates before a contextual search', () => {
  const name = 'Example';
  const cid = makePlace({ name, identities: ['cid:1234'], mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Example' });
  const googleId = makePlace({ name, identities: ['google:ChITest'] });
  const coordinate = makePlace({ name, latitude: '37.8', longitude: '23.7' });
  const fallback = makePlace({ name, sourceCategory: 'Fırın', city: 'Glyfada', mapsUrl: 'https://google.com/maps/search/Example' });
  assert.deepEqual(mapTarget(cid), { kind: 'place', url: 'https://www.google.com/maps?cid=1234' });
  assert.equal(new URL(googleLink(googleId)).searchParams.get('query_place_id'), 'ChITest');
  assert.equal(mapTarget(coordinate).kind, 'point');
  assert.equal(new URL(googleLink(coordinate)).searchParams.get('query'), '37.8,23.7');
  assert.equal(mapTarget(fallback).kind, 'search');
  assert.equal(new URL(googleLink(fallback)).searchParams.get('query'), 'Example, bakery, Glyfada');
  assert.equal(parseCsv(exportCsv([cid]), 'PlacesVault.csv').places[0].mapsUrl, googleLink(cid));
});

test('a later exact Maps link replaces a generic query and keeps archive notes', () => {
  const list = 'Gezilecek yerler';
  const generic = makePlace({
    name: 'Example', mapsUrl: 'https://www.google.com/maps/search/Example',
    note: 'My note', lists: [list], identities: ['maps-row:example|example|1'],
  });
  const exact = makePlace({
    name: 'Example', mapsUrl: 'https://www.google.com/maps/place/Example/data=!4m2!3m1!1s0x12:0x34',
    lists: [list], identities: generic.identities,
  });
  const [updated] = mergeImport({ ...emptyVault(), places: [generic] }, [exact], []).places;
  assert.equal(directMapLink(generic), '');
  assert.equal(updated.mapsUrl, exact.mapsUrl);
  assert.equal(updated.note, generic.note);
});

test('Google labels are stored exactly and verified details take precedence over a later list label', () => {
  const google = { name: 'Example', rating: '4,9', identities: ['maps-row:example|example|1'] };
  for (const label of ['Alman', 'Türk', 'Dondurma', 'Sandviç', 'İran', 'El yapımı dondurma dükkânı']) {
    assert.equal(makePlace({ ...google, sourceCategory: label }).sourceCategory, label);
  }
  const legacy = makePlace({ ...google, sourceCategory: 'Dondurma dükkanı' });
  const list = makePlace({ ...google, sourceCategory: 'Dondurma', categoryLabelSource: 'list' });
  const details = makePlace({ ...google, sourceCategory: 'El yapımı dondurma dükkânı', categoryLabelSource: 'details' });
  const refresh = { refreshGoogleDetails: true };
  assert.equal(mergePlace(legacy, list, refresh).sourceCategory, 'Dondurma');
  assert.equal(mergePlace(list, details, refresh).sourceCategory, details.sourceCategory);
  assert.equal(mergePlace(details, list, refresh).sourceCategory, details.sourceCategory);
  const changed = makePlace({ ...google, sourceCategory: 'Dondurma', categoryLabelSource: 'details' });
  assert.equal(mergePlace(details, changed, refresh).sourceCategory, changed.sourceCategory);
  assert.equal(parseCsv(exportCsv([details]), 'Test.csv').places[0].categoryLabelSource, 'details');
  assert.equal(parseJson(JSON.stringify(exportGeoJson([{ ...details, latitude: 40, longitude: 30 }])), 'Test.geojson')
    .places[0].categoryLabelSource, 'details');
});

test('local distance uses valid coordinates and works across the antimeridian', () => {
  const origin = { latitude: 0, longitude: 179.99 };
  assert.equal(distanceInKilometers(origin, origin), 0);
  const nearby = distanceInKilometers(origin, { latitude: 0, longitude: -179.99 });
  assert.ok(nearby > 2.2 && nearby < 2.3);
  assert.equal(distanceInKilometers(origin, { latitude: 91, longitude: 0 }), null);
  assert.equal(distanceInKilometers(origin, { latitude: 0, longitude: null }), null);
});

test('GPX exports coordinate points and escapes text and map links', () => {
  const place = makePlace({ name: 'Pınar & Göl <üst>', latitude: 1e-8, longitude: 180,
    address: 'Örnek adres', category: 'Doğa', note: 'Özel not', mapsUrl: 'https://www.google.com/maps?cid=1&hl=tr' });
  const result = exportGpx([place, makePlace({ name: 'Koordinatsız nokta' })]);
  assert.equal((result.match(/<wpt /g) || []).length, 1);
  assert.match(result, /lat="0\.000000010000" lon="-180"/);
  assert.ok(result.includes('<name>Pınar &amp; Göl &lt;üst&gt;</name>'));
  assert.ok(result.includes('cid=1&amp;hl=tr'));
  assert.ok(result.includes('<type>Doğa</type>'));
  assert.ok(!result.includes('Özel not'));
});

test('KML groups places into category folders with notes and Google and Apple map links', () => {
  const nature = makePlace({ name: 'Pınar & Göl <üst>', latitude: 1e-8, longitude: 180, category: 'Doğa', note: 'Özel not',
    sourceNotes: [{ list: 'Gezi', text: 'özel NOT' }, { list: 'Gezi', text: 'Google notu' }], mapsUrl: 'https://www.google.com/maps?cid=1&hl=tr' });
  const cafe = makePlace({ name: 'Kahve', latitude: 40.4168, longitude: -3.7038, city: 'Madrid', country: 'İspanya' });
  const tea = makePlace({ name: 'Çay evi', latitude: 41, longitude: 29, category: 'Çay', address: 'Örnek sokak 1' });
  const tree = makePlace({ name: 'Ağaç', latitude: 41.5, longitude: 29, category: 'Ağaç' });
  const result = exportKml([nature, cafe, tea, tree, makePlace({ name: 'Koordinatsız nokta', category: 'Doğa' })], 'Gezi & plan');
  assert.ok(result.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">'));
  assert.ok(result.includes('<name>Gezi &amp; plan</name>'));
  assert.deepEqual([...result.matchAll(/<Folder>\n    <name>([^<]*)</g)].map(match => match[1]), ['Ağaç', 'Çay', 'Doğa', 'Kategorisiz']);
  assert.equal((result.match(/<Placemark>/g) || []).length, 4);
  assert.doesNotMatch(result, /Koordinatsız/);
  assert.ok(result.includes('<name>Pınar &amp; Göl &lt;üst&gt;</name><description>Özel not\nGoogle notu\n' +
    'Google Haritalar: https://www.google.com/maps?cid=1&amp;hl=tr\n' +
    'Apple Haritalar: https://maps.apple.com/?ll=0.00000001,180&amp;q=P%C4%B1nar%20%26%20G%C3%B6l%20%3C%C3%BCst%3E</description>' +
    '<Point><coordinates>180,0.00000001</coordinates></Point>'));
  assert.ok(result.includes('<description>Madrid, İspanya\nGoogle Haritalar: https://www.google.com/maps/search/?api=1&amp;query=40.4168%2C-3.7038\n'));
  assert.ok(result.includes('<description>Örnek sokak 1\n'));
  assert.match(exportKml([]), /<name>PlacesVault<\/name>\n<\/Document>/);
  assert.equal(appleMapsLink(cafe), 'https://maps.apple.com/?ll=40.4168,-3.7038&q=Kahve');
  assert.equal(appleMapsLink(makePlace({ name: 'Adres yok' })), '');
});

test('KML keeps at most ten folders so Google My Maps imports every place', () => {
  const sizes = { Ada: 5, Bahçe: 1, Cami: 4, Çarşı: 2, Dağ: 6, Ev: 3, Fırın: 7, Göl: 8, Han: 9, Işık: 1, Kale: 10 };
  const places = Object.entries(sizes).flatMap(([category, count]) =>
    Array.from({ length: count }, (_, index) => makePlace({ name: `${category} ${index + 1}`, category, latitude: 40, longitude: 29 })));
  places.push(makePlace({ name: 'Boşta', latitude: 40, longitude: 29 }));
  const result = exportKml(places);
  const folders = [...result.matchAll(/<Folder>\n    <name>([^<]*)<\/name>\n([\s\S]*?)  <\/Folder>/g)];
  assert.deepEqual(folders.map(([, name, body]) => [name, (body.match(/<Placemark>/g) || []).length]), [
    ['Ada', 5], ['Cami', 4], ['Dağ', 6], ['Ev', 3], ['Fırın', 7], ['Göl', 8], ['Han', 9], ['Kale', 10], ['Çarşı', 2], ['Diğer kategoriler', 3],
  ].sort(([left], [right]) => left === 'Diğer kategoriler' ? 1 : right === 'Diğer kategoriler' ? -1 : left.localeCompare(right, 'tr')));
  assert.equal((result.match(/<Placemark>/g) || []).length, places.length, 'No place is left out');
  const other = folders.at(-1)[2];
  assert.deepEqual([...other.matchAll(/<description>Kategori: ([^\n]*)/g)].map(match => match[1]), ['Bahçe', 'Işık', 'Kategorisiz']);
  assert.doesNotMatch(folders[0][2], /Kategori:/);
  const ten = exportKml(places.filter(place => !['Bahçe', 'Işık'].includes(place.category)));
  assert.deepEqual([...ten.matchAll(/<Folder>\n    <name>([^<]*)/g)].map(match => match[1]).at(-1), 'Kategorisiz', 'Ten folders fit as they are');
});

test('CSV spreadsheet protection keeps notes, phones and list attribution reversible', () => {
  const source = makePlace({
    name: "'Quoted name", phone: '+34600000000', note: '=literal', lists: ['Day 1 | Madrid'], tags: ['Cafe | Outdoor'],
    sourceNotes: [{ list: 'Day 1 | Madrid', text: 'Keep commas, "quotes" and\nline breaks.' }],
  });
  const exported = exportCsv([source]);
  assert.ok(exported.includes('"\'+34600000000"'));
  const [restored] = parseCsv(exported, 'Export.csv').places;
  for (const field of ['name', 'phone', 'note', 'lists', 'tags', 'sourceNotes']) assert.deepEqual(restored[field], source[field], field);
  assert.equal(parseCsv("Name,Note\nPark,'=literal", 'External.csv').places[0].sourceNotes[0].text, "'=literal");
});

test('GeoJSON preserves portable metadata and geographic coordinate order', () => {
  const source = makePlace({
    name: 'Park', latitude: 0.0000001, longitude: -3.2, hours: '09:00', phone: '+34600000000',
    website: 'https://example.org/', photoUrl: 'https://example.org/photo', placeId: 'ChITest', published: '2025-01-02',
  });
  const exported = exportGeoJson([source]);
  assert.deepEqual(exported.features[0].geometry.coordinates, [-3.2, 0.0000001]);
  const [restored] = parseJson(JSON.stringify(exported), 'Export.geojson').places;
  for (const field of ['latitude', 'longitude', 'hours', 'phone', 'website', 'photoUrl', 'placeId', 'published']) {
    assert.equal(restored[field], source[field], field);
  }
});

test('personal organization stays separate from source tags through exports and later imports', () => {
  const place = makePlace({
    name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1', latitude: 40, longitude: 3,
    tags: ['From Takeout'], personalTags: ['Hafta sonu', 'Gezi | Atina'], visitStatus: 'visited',
  });
  const csv = parseCsv(exportCsv([place]), 'Test.csv').places[0];
  const geo = parseJson(JSON.stringify(exportGeoJson([place])), 'Test.geojson').places[0];
  const incoming = makePlace({ name: 'Park', mapsUrl: place.mapsUrl, tags: ['Another Google label'], visitStatus: 'planned' });
  const merged = mergeImport({ ...emptyVault(), places: [place] }, [incoming], []).places[0];
  for (const restored of [csv, geo, merged]) {
    assert.deepEqual(restored.personalTags, place.personalTags);
    assert.equal(restored.visitStatus, 'visited');
    assert.ok(restored.tags.includes('From Takeout'));
  }
});

test('Maps closure and new-category information survive CSV and GeoJSON without replacing the type', () => {
  const place = makePlace({
    name: 'Trail', latitude: 40, longitude: -3, sourceCategory: 'Hiking area',
    sourceStatus: 'CLOSED_PERMANENTLY', category: 'Hiking', categoryNew: true,
  });
  for (const restored of [
    parseCsv(exportCsv([place]), 'PlacesVault.csv').places[0],
    parseJson(JSON.stringify(exportGeoJson([place])), 'PlacesVault.geojson').places[0],
  ]) {
    assert.equal(restored.sourceStatus, 'closed_permanently');
    assert.equal(restored.sourceCategory, 'Hiking area');
    assert.equal(restored.category, 'Hiking');
    assert.equal(restored.categoryNew, true);
  }
});

test('Google Maps links drop account and tracking values so repeated captures stay comparable', () => {
  const place = 'https://www.google.com/maps/place/Forno+Rosso/data=!4m2!3m1!1s0x0:0x7b';
  assert.equal(mapsLink(`${place}?authuser=2&entry=ttu&g_ep=test`), place);
  assert.equal(mapsLink('https://www.google.com/maps/search/?api=1&authuser=1&query=place_id:ChIJx&hl=tr'),
    'https://www.google.com/maps/search/?api=1&query=place_id:ChIJx&hl=tr');
  assert.equal(mapsLink('https://maps.google.com/?cid=7'), 'https://maps.google.com/?cid=7');

  const stored = { ...makePlace({ name: 'Plaza Mayor', mapsUrl: 'https://www.google.com/maps/place/Plaza+Mayor' }),
    mapsUrl: 'https://www.google.com/maps/place/Plaza+Mayor?authuser=2&g_ep=old' };
  const incoming = makePlace({ name: 'Plaza Mayor', mapsUrl: 'https://www.google.com/maps/place/Plaza+Mayor?g_ep=new', note: 'Fresh' });
  const merged = mergeImport({ places: [stored], categories: [] }, [incoming], []);
  assert.deepEqual([merged.added, merged.merged], [0, 1]);
  assert.equal(directMapLink(merged.places[0]), '');
});

test('dropped pins with coordinate links do not count as missing a map link', () => {
  const missing = placeGapFields.link.missing;
  assert.equal(missing(makePlace({ name: 'İşaretli yer', mapsUrl: 'https://www.google.com/maps/search/12.5,34.25' })), false);
  assert.equal(missing(makePlace({ name: 'Pin', mapsUrl: 'https://maps.google.com/?q=40.1,-3.2' })), false);
  assert.equal(missing(makePlace({ name: 'Named', mapsUrl: 'https://www.google.com/maps/place/Named/data=!3d40.1!4d-3.2' })), true);
  assert.equal(missing(makePlace({ name: 'Search', mapsUrl: 'https://www.google.com/maps/search/Named+cafe' })), true);
  assert.equal(missing(makePlace({ name: 'Coordinates only', latitude: 40.1, longitude: -3.2 })), true);
  assert.equal(missing(makePlace({ name: 'Linked', mapsUrl: 'https://maps.google.com/?cid=9' })), false);
});

test('bird’s-eye distances match known great-circle distances between cities', () => {
  const at = (latitude, longitude) => ({ latitude, longitude });
  const close = (actual, expected, tolerance) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not about ${expected}`);
  close(distanceInKilometers(at(51.5074, -0.1278), at(48.8566, 2.3522)), 343.6, 1);
  close(distanceInKilometers(at(40.4168, -3.7038), at(41.3874, 2.1686)), 505, 2);
  close(distanceInKilometers(at(40.6413, -73.7781), at(51.47, -0.4543)), 5540, 10);
  close(distanceInKilometers(at(-18.1416, 178.4419), at(-13.8333, -171.7667)), 1150, 10);
});
