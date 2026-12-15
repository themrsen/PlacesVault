import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { countryAt, placeCity, placeCountry } from '../src/location.mjs';
import { archive, map } from './helpers/archive.mjs';

test('the city and country are read from the address formats Google uses', () => {
  for (const [address, city, country] of [
    ['Calle de Alcalá, 42, 28014 Madrid, España', 'Madrid', 'İspanya'],
    ['C. de Felipe IV, s/n, Retiro, 28014 Madrid, Spain', 'Madrid', 'İspanya'],
    ['Caferağa, Moda Cd. No:5, 34710 Kadıköy/İstanbul, Türkiye', 'İstanbul', 'Türkiye'],
    // Google leaves out the reader's own country; the Turkish form still tells it.
    ['Sultanahmet, Fatih/İstanbul', 'İstanbul', 'Türkiye'],
    ['Piazza del Colosseo, 1, 00184 Roma RM, Italia', 'Roma', 'İtalya'],
    ['Rue de Rivoli, 75001 Paris, France', 'Paris', 'Fransa'],
    ['Westminster, London SW1A 0AA, United Kingdom', 'London', 'Birleşik Krallık'],
    ['20 W 34th St., New York, NY 10001, United States', 'New York', 'Amerika Birleşik Devletleri'],
    ['Athina 105 58, Greece', 'Athina', 'Yunanistan'],
    ['Dam 1, 1012 JS Amsterdam, Netherlands', 'Amsterdam', 'Hollanda'],
    ['1 Chome-1-2 Oshiage, Sumida City, Tokyo 131-0045, Japan', 'Tokyo', 'Japonya'],
    ['Av. Paulista, 1578 - Bela Vista, São Paulo - SP, 01310-200, Brazil', 'São Paulo', 'Brezilya'],
    ['Av. Juárez, Centro, 06000 Ciudad de México, CDMX, Mexico', 'Ciudad de México', 'Meksika'],
    ['Sheikh Mohammed bin Rashid Blvd - Downtown Dubai - Dubai - United Arab Emirates', 'Dubai', 'Birleşik Arap Emirlikleri'],
    ['Szent István tér 1, Budapest, 1051 Hungary', 'Budapest', 'Macaristan'],
    ['10 Bayfront Ave, Singapore 018956', '', 'Singapur'],
    ['Praça do Comércio, 1100-148 Lisboa, Portugal', 'Lisboa', 'Portekiz'],
    ['Rynek Główny, 31-042 Kraków, Poland', 'Kraków', 'Polonya'],
    ['Staroměstské nám. 1, 110 00 Praha 1, Czechia', 'Praha', 'Çekya'],
    ['Toronto, ON M5V 3L9, Canada', 'Toronto', 'Kanada'],
    ['Sydney NSW 2000, Australia', 'Sydney', 'Avustralya'],
    ['Reykjavík, Iceland', 'Reykjavík', 'İzlanda'],
    ['İstanbul, Türkiye', 'İstanbul', 'Türkiye'],
    // Without a country or a postal code, a street can't be told apart from a town.
    ['Moda Cd. No:5, Kadıköy', '', ''],
    ['Calle Mayor 5, 12 34', '', ''],
    ['NY 10001, USA', '', 'Amerika Birleşik Devletleri'],
    ['Kadıköy', '', ''],
    ['', '', ''],
  ]) {
    const place = { address };
    assert.deepEqual([placeCity(place), placeCountry(place)], [city, country], address);
  }
});

test('a saved city or country wins over the address, and other spellings and codes become one name', () => {
  const address = 'Rue de Rivoli, 75001 Paris, France';
  assert.equal(placeCity({ city: 'Lyon', address }), 'Lyon');
  assert.equal(placeCity({ city: ' Kadıköy/İstanbul ' }), 'İstanbul');
  assert.equal(placeCity({ city: 'İstanbul/' }), 'İstanbul/');
  assert.equal(placeCity({}), '');
  assert.equal(placeCountry({ country: 'España', address }), 'İspanya');
  assert.equal(placeCountry({ country: 'es' }), 'İspanya');
  assert.equal(placeCountry({ country: 'TURKEY' }), 'Türkiye');
  assert.equal(placeCountry({ country: 'Bhutan' }), 'Bhutan');
  assert.equal(placeCountry({}), '');
});

test('a place whose address leaves out the country takes it from where its coordinates fall', () => {
  for (const [latitude, longitude, country, label] of [
    [40.4168, -3.7038, 'İspanya', 'Madrid'], [52.52, 13.405, 'Almanya', 'Berlin'], [37.9838, 23.7275, 'Yunanistan', 'Athens'],
    [36.8933, 27.2878, 'Yunanistan', 'an island a few kilometres off another country'], [37.0344, 27.4305, 'Türkiye', 'the shore across'],
    [43.9424, 12.4578, 'San Marino', 'an enclave'], [41.9028, 12.4964, 'İtalya', 'the country around it'],
    [-29.31, 27.48, 'Lesotho', 'a country Turkish names come from the map for'],
    [41.33, 2.3, 'İspanya', 'just offshore'], [40, 1.5, '', 'far out at sea'], [30, -40, '', 'mid-ocean'],
    [Number.NaN, 0, '', 'no coordinates'],
  ]) assert.equal(countryAt(latitude, longitude), country, label);
  assert.equal(countryAt(40.4168, -3.7038), 'İspanya', 'A second look comes from what was found before');
  const basque = 'Kalea 1, 20018 Donostia/San Sebastián, Gipuzkoa';
  assert.equal(placeCountry({ address: basque, latitude: 43.3183, longitude: -1.9812 }), 'İspanya');
  assert.equal(placeCountry({ address: basque }), 'Türkiye', 'Without coordinates the Turkish address form still decides');
  assert.equal(placeCountry({ address: 'Calle Mayor 5, 28013 Madrid', latitude: 40.4153, longitude: -3.7074 }), 'İspanya');
  assert.equal(placeCountry({ address: 'Rue de Rivoli, 75001 Paris, France', latitude: 40.4168, longitude: -3.7038 }), 'Fransa',
    'An address that names the country wins');
});

test('a whole-country address, a place near a country and other spellings are read', () => {
  for (const [address, country] of [['Almanya', 'Almanya'], ['Yunanistan yakınında', 'Yunanistan'], ['Near Greece', 'Yunanistan'],
    ['Cerca de Grecia', 'Yunanistan'], ['Ferhadija 1, Sarajevo 71000, Bosna Hersek', 'Bosna-Hersek']]) {
    assert.equal(placeCountry({ address }), country, address);
  }
  for (const [place, city] of [
    [{ address: 'Königsallee 1, 40212 Düsseldorf-Stadtbezirk 1, Almanya' }, 'Düsseldorf'],
    [{ address: 'Karl-Marx-Allee 1, 10178 Berlin-Bezirk Friedrichshain-Kreuzberg, Germany' }, 'Berlin'],
    [{ address: 'Via Roma 1, Capaccio Paestum SA, Italy' }, 'Capaccio Paestum'],
    [{ address: 'Seestraße 1, 83700 Rottach-Egern, Germany' }, 'Rottach-Egern'],
    [{ city: 'Salerno ili' }, 'Salerno'], [{ city: 'Province of Matera' }, 'Matera'], [{ city: 'Köln-Stadtteil Ehrenfeld' }, 'Köln'],
  ]) assert.equal(placeCity(place), city, JSON.stringify(place));
});

test('countries and cities are chosen in lists, and the cities follow the chosen countries', async t => {
  const places = [
    makePlace({ name: 'Luna', address: 'Calle de Alcalá, 42, 28014 Madrid, España', mapsUrl: map(1) }),
    makePlace({ name: 'Mar', address: 'Passeig de Gràcia, 92, 08008 Barcelona, Spain', mapsUrl: map(2) }),
    makePlace({ name: 'Moda', address: 'Caferağa, Moda Cd. No:5, 34710 Kadıköy/İstanbul', mapsUrl: map(3) }),
    makePlace({ name: 'Tram', city: 'Lisboa', country: 'PT', mapsUrl: map(4) }),
    makePlace({ name: 'Nowhere', mapsUrl: map(5) }),
  ];
  const app = await archive(t, { vault: { places, categories: [] } });
  const { $, action } = app;
  const names = () => app.visibleRows().map(row => row.querySelector('strong').textContent);
  const options = id => [...$(`${id}-options`).querySelectorAll('input')];
  const labels = id => options(id).map(box => box.closest('label').textContent);
  const pick = (id, value) => {
    const box = options(id).find(item => item.value === value);
    box.checked = !box.checked;
    app.fire(box, 'change');
  };
  assert.equal($('country-field').hidden, false);
  assert.deepEqual(labels('country'), ['İspanya2', 'Portekiz1', 'Türkiye1']);
  assert.deepEqual(labels('city'), ['Barcelona1', 'İstanbul1', 'Lisboa1', 'Madrid1']);

  pick('country', 'ispanya');
  assert.deepEqual(names(), ['Luna', 'Mar']);
  assert.equal($('country-summary').textContent, 'İspanya');
  assert.deepEqual(labels('city'), ['Barcelona1', 'Madrid1']);
  pick('city', 'madrid');
  assert.deepEqual(names(), ['Luna']);
  assert.equal(app.window.location.hash, '#/?ulke=ispanya&sehir=madrid');
  assert.equal($('filter-count').textContent, '(2)');

  // A city outside the countries now chosen is let go.
  pick('country', 'turkiye');
  assert.equal($('country-summary').textContent, '2 ülke');
  assert.deepEqual(names(), ['Luna']);
  pick('country', 'ispanya');
  assert.deepEqual(labels('city'), ['İstanbul1']);
  assert.equal($('city-summary').textContent, 'Tüm şehirler');
  assert.deepEqual(names(), ['Moda']);
  action('clear-multi', $('country-field'));
  assert.deepEqual(labels('city'), ['Barcelona1', 'İstanbul1', 'Lisboa1', 'Madrid1']);
  assert.equal(names().length, 5);

  pick('city', 'lisboa');
  pick('city', 'istanbul');
  assert.equal($('city-summary').textContent, '2 şehir');
  assert.deepEqual(names(), ['Moda', 'Tram']);
  action('clear-multi', $('city-field'));

  // Tabbing out of a list closes it; focus on the list itself, or nowhere, keeps it open.
  const leave = relatedTarget => $('country-search').dispatchEvent(new app.window.FocusEvent('focusout', { bubbles: true, relatedTarget }));
  action('toggle-multi', $('country-field'));
  leave($('country-panel'));
  leave(null);
  assert.equal($('country-panel').hidden, false);
  leave($('city-toggle'));
  assert.equal($('country-panel').hidden, true);
  leave($('city-toggle'));
  assert.equal($('country-toggle').getAttribute('aria-expanded'), 'false');

  // Searching finds a country by its Turkish name, whatever language the address is in.
  app.input('search', 'ispanya madrid', 'input');
  assert.deepEqual(names(), ['Luna']);
});

test('a country and city in the address open the archive already narrowed', async t => {
  const places = [
    makePlace({ name: 'Luna', address: 'Calle de Alcalá, 42, 28014 Madrid, España', mapsUrl: map(1) }),
    makePlace({ name: 'Moda', address: 'Caferağa, Moda Cd. No:5, 34710 Kadıköy/İstanbul', mapsUrl: map(2) }),
  ];
  const app = await archive(t, { vault: { places, categories: [] }, url: 'https://placesvault.test/#/?ulke=turkiye&sehir=madrid' });
  assert.deepEqual(app.visibleRows().map(row => row.querySelector('strong').textContent), ['Moda']);
  assert.equal(app.$('city-summary').textContent, 'Tüm şehirler');
  assert.equal(app.window.location.hash, '#/?ulke=turkiye');
});
