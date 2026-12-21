// Layout checks in a real browser: the single-file archive is opened at several window widths, with a full archive
// and with its windows open, and nothing may scroll sideways, overlap another control or be cut off at the edge.
// These are measurements, not picture comparisons, so fonts that differ between machines do not fail them.
// Run with `npm run test:layout`. CHROME_PATH points at a browser of your own; otherwise Playwright's Chromium is used.
// Each screen is also saved to test/layout/output/ to look at.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { makePlace } from '../../src/places.mjs';

const page = await readFile(new URL('../../PlacesVault.html', import.meta.url));
const root = new URL('../../', import.meta.url);
const types = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const output = fileURLToPath(new URL('./output/', import.meta.url));
const widths = [[640, 720], [800, 700], [1024, 768], [1280, 800], [1440, 900], [1920, 1080]];
const longCategory = 'Çocuklarla gidilebilecek açık hava etkinlikleri ve piknik alanları';
const categories = ['Restoranlar', 'Kafeler', 'Müzeler', 'Parklar', 'Barlar', 'Kitapçılar', 'Fırınlar', 'Plajlar', 'Galeriler',
  'Konser salonları', 'Hamamlar', 'Antikacılar', 'Kahve kavurucuları', 'Oteller', 'Kamp alanları', 'Şarap barları', 'Pazarlar',
  'Manzara noktaları', longCategory];
const lists = ['Madrid - Yemek', 'Atina gezisi', 'İstanbul kahve', 'Bir gün mutlaka gitmek istediğim çok uzun adlı liste', 'Hafta sonu'];

// A full archive with the long names that break layouts: a long place, a long category and a long list.
function archive() {
  const places = Array.from({ length: 60 }, (_, index) => makePlace({
    name: index === 0 ? 'Restaurante Casa Lucio de los Hermanos Martínez y la Familia Fernández — Cava Baja' :
      `${['Ada', 'Ayva', 'Çınar', 'Liman', 'Kule'][index % 5]} ${['Kafe', 'Restoran', 'Müze', 'Park', 'Fırın', 'Plaj'][index % 6]} ${index}`,
    mapsUrl: `https://maps.google.com/?cid=${1000 + index}`,
    address: index === 0 ? 'Calle de la Cava Baja, 35, Distrito Centro, Barrio de La Latina, 28005 Madrid, İspanya' : `${index} Örnek Sokak, Madrid`,
    category: index % 3 ? categories[index % categories.length] : '', rating: (3.5 + (index % 15) / 10).toFixed(1),
    reviewCount: String(100 + index * 37), sourceCategory: ['Restoran', 'Kafe', 'Müze', 'Park'][index % 4],
    latitude: 40.4 + index / 500, longitude: -3.7 + index / 400, lists: index === 0 ? lists : [lists[index % lists.length]],
  }));
  return { places, categories, importHistory: [] };
}

let server;
let browser;
let url;

before(async () => {
  // The archive is the single file; the extension's popup and the modules it loads come from this checkout.
  server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://local').pathname;
    if (!/^\/(extension|src|vendor\/qrcode-generator)\/[\w./-]+$/.test(path) || path.includes('..')) {
      response.writeHead(200, { 'content-type': types['.html'] });
      response.end(page);
      return;
    }
    try {
      const body = await readFile(new URL(`.${path}`, root));
      response.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  await mkdir(output, { recursive: true });
});

after(async () => {
  await browser?.close();
  server?.close();
});

async function open(width, height, data = archive(), locale = 'tr-TR') {
  const context = await browser.newContext({ viewport: { width, height }, locale, reducedMotion: 'reduce' });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', error => errors.push(error.message));
  await tab.goto(url);
  await tab.waitForSelector('#view-title');
  await tab.evaluate(vault => new Promise((resolve, reject) => {
    const request = indexedDB.open('PlacesVault', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('library');
    request.onsuccess = () => {
      const transaction = request.result.transaction('library', 'readwrite');
      transaction.objectStore('library').put(vault, 'placesvault-v1');
      transaction.oncomplete = () => { request.result.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), data);
  await tab.reload();
  await tab.waitForSelector(data.places.length ? '#places-body tr' : '#welcome:not([hidden])');
  return { tab, context, errors };
}

// What a person would see as broken on this screen. Inside an open window only the window counts.
function problems(tab) {
  return tab.evaluate(() => {
    const found = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) found.push(`the page scrolls sideways (${root.scrollWidth} > ${root.clientWidth})`);
    // The part of an element left on screen once every scrolling or clipping box around it has cut it.
    const shown = element => {
      let { left, top, right, bottom } = element.getBoundingClientRect();
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const box = parent.getBoundingClientRect();
        left = Math.max(left, box.left); top = Math.max(top, box.top);
        right = Math.min(right, box.right); bottom = Math.min(bottom, box.bottom);
      }
      return right - left > 2 && bottom - top > 2 ? { left, top, right, bottom } : null;
    };
    // A bar or header that stays put while the page scrolls floats over the content by design; only controls on the
    // same layer must keep apart.
    const layer = element => {
      for (let node = element; node; node = node.parentElement) if (['fixed', 'sticky'].includes(getComputedStyle(node).position)) return node;
      return null;
    };
    const label = element => `${element.id ? `#${element.id}` : element.tagName.toLowerCase()} “${
      (element.getAttribute('aria-label') || element.textContent).trim().replace(/\s+/g, ' ').slice(0, 32)}”`;
    const scope = document.querySelector('dialog[open]') || document.body;
    const controls = [...scope.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, h1, h2, .storage-label')]
      .filter(element => element.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .map(element => ({ element, box: shown(element), layer: layer(element) })).filter(item => item.box);
    for (const [index, first] of controls.entries()) {
      if (first.box.left < -1 || first.box.right > root.clientWidth + 1) found.push(`${label(first.element)} is cut off at the edge`);
      for (const second of controls.slice(index + 1)) {
        if (first.element.contains(second.element) || second.element.contains(first.element) || first.layer !== second.layer) continue;
        const across = Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left);
        const down = Math.min(first.box.bottom, second.box.bottom) - Math.max(first.box.top, second.box.top);
        if (across > 2 && down > 2) found.push(`${label(first.element)} overlaps ${label(second.element)}`);
      }
    }
    const dialog = document.querySelector('dialog[open]');
    if (dialog) {
      const box = dialog.getBoundingClientRect();
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1) found.push(`${label(dialog.querySelector('h2'))} does not fit the window`);
    }
    return found;
  });
}

// Every button that can be pressed, hovered in turn: its text must stay readable on the colour hovering gives it.
async function hoverProblems(tab) {
  const found = [];
  const buttons = await tab.$$('button:not(:disabled):visible, a.button:visible, .actions a:visible, summary:visible, select:visible');
  for (const button of buttons) {
    await button.hover({ timeout: 2000 }).catch(() => {});
    const result = await button.evaluate(element => {
      const channels = value => (value.match(/[\d.]+/g) || []).map(Number);
      const luminance = ([red, green, blue]) => [red, green, blue].map(value => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      let background = null;
      for (let node = element; node && !background; node = node.parentElement) {
        const color = channels(getComputedStyle(node).backgroundColor);
        if (color.length === 3 || (color.length === 4 && color[3] > 0.5)) background = color;
      }
      const text = channels(getComputedStyle(element).color);
      const [light, dark] = [luminance(text), luminance(background || [255, 255, 255])].sort((a, b) => b - a);
      const ratio = (light + 0.05) / (dark + 0.05);
      const name = (element.getAttribute('aria-label') || element.textContent).trim().replace(/\s+/g, ' ').slice(0, 32);
      return ratio < 4.5 && element.textContent.trim() ? `“${name}” is hard to read on hover (${ratio.toFixed(1)}:1)` : '';
    });
    if (result) found.push(result);
  }
  await tab.mouse.move(0, 0);
  return found;
}

async function look(tab, name) {
  await tab.screenshot({ path: `${output}${name}.png` });
  assert.deepEqual(await problems(tab), [], name);
}

const click = (tab, action) => tab.evaluate(name => document.querySelector(`[data-action="${name}"]`).click(), action);

test('every page fits each window width, with long names and the filters open', async () => {
  for (const [width, height] of widths) {
    const { tab, context, errors } = await open(width, height);
    await look(tab, `home-${width}`);
    await tab.click('#filter-toggle');
    await look(tab, `filters-${width}`);
    await tab.goto(`${url}#/kategori/${encodeURIComponent(longCategory)}`);
    await tab.waitForSelector('#places-body tr');
    await look(tab, `category-${width}`);
    await tab.goto(`${url}#/liste/${encodeURIComponent(lists[3])}`);
    await tab.waitForSelector('#places-body tr');
    await look(tab, `list-${width}`);
    await tab.check('#places-body tr:first-child input[type="checkbox"]');
    await look(tab, `selected-${width}`);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('every window fits a small and a usual screen', async () => {
  const windows = ['import', 'export', 'open-backup', 'open-health', 'open-history', 'help', 'add-category', 'ai-categorize'];
  for (const [width, height] of [[800, 600], [1280, 800]]) {
    const { tab, context, errors } = await open(width, height);
    for (const name of windows) {
      await click(tab, name);
      await tab.waitForSelector('dialog[open]');
      await look(tab, `window-${name}-${width}`);
      await tab.keyboard.press('Escape');
      await tab.waitForFunction(() => !document.querySelector('dialog[open]'));
    }
    await tab.click('#places-body tr:first-child .place-name');
    await tab.waitForSelector('dialog[open]');
    await look(tab, `window-place-${width}`);
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('dialog[open]'));
    await tab.click('#places-body tr:first-child .category-pick');
    await tab.waitForSelector('dialog[open]');
    await look(tab, `window-row-category-${width}`);
    // The picker's list takes the first Escape, the window the second.
    await tab.keyboard.press('Escape');
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('dialog[open]'));
    // The Kategorisiz page carries the preview; a list page carries the way to remove the list.
    await tab.goto(`${url}#/kategorisiz`);
    await tab.waitForSelector('#categorize-bar:not([hidden])');
    await look(tab, `uncategorized-${width}`);
    await tab.click('#categorize-page');
    await tab.waitForSelector('dialog[open]');
    await look(tab, `window-suggestions-${width}`);
    await tab.keyboard.press('Escape');
    await tab.waitForFunction(() => !document.querySelector('dialog[open]'));
    await tab.goto(`${url}#/liste/${encodeURIComponent(lists[3])}`);
    await tab.waitForSelector('#remove-list:not([hidden])');
    await tab.click('#remove-list');
    await tab.waitForSelector('dialog[open]');
    await look(tab, `window-remove-list-${width}`);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('an empty archive fits each window width', async () => {
  for (const [width, height] of widths) {
    const { tab, context } = await open(width, height, { places: [], categories: [], importHistory: [] });
    await look(tab, `empty-${width}`);
    await context.close();
  }
});

test('buttons stay readable while the pointer is on them, in the archive and in the extension window', async () => {
  const { tab, context } = await open(1280, 800);
  assert.deepEqual(await hoverProblems(tab), [], 'archive');
  await context.close();
  // The extension window, in the states that show its buttons: on a Maps tab, elsewhere, and with a result.
  const states = {
    maps: { tab: 'https://www.google.com/maps/@40.4,-3.7,12z' },
    elsewhere: { tab: 'https://example.com/' },
    result: { tab: 'https://www.google.com/maps/@40.4,-3.7,12z', status: { phase: 'done', name: 'Napoli - Pizza', found: 41, expected: 41, added: 1, merged: 40, message: '' } },
  };
  for (const [name, state] of Object.entries(states)) {
    const popup = await browser.newContext({ viewport: { width: 360, height: 640 }, locale: 'tr-TR', reducedMotion: 'reduce' });
    await popup.addInitScript(({ tab: address, status }) => {
      globalThis.chrome = {
        tabs: { query: async () => [{ id: 1, url: address }], create: async () => {} },
        runtime: { sendMessage: async message => message.type === 'capture-status' ? { status } : { ok: true }, getURL: path => path },
        storage: { session: { onChanged: { addListener() {} } } },
      };
    }, state);
    const window = await popup.newPage();
    await window.goto(`${url}extension/popup.html`);
    await window.waitForFunction(() => document.body.dataset.context);
    await window.screenshot({ path: `${output}popup-${name}.png` });
    assert.deepEqual(await hoverProblems(window), [], `popup ${name}`);
    await popup.close();
  }
});

// Small fictional archive for documentation. Keep the stress fixtures above separate.
function sampleArchive() {
  const examples = [
    ['Alba Coffee', 'Coffee shop', 'Cafés', 'Madrid weekend'],
    ['Atelier Norte', 'Art gallery', 'Museums & Art', 'Madrid weekend'],
    ['Brisa Bakery', 'Bakery', 'Bakeries & Desserts', 'Lisbon trip'],
    ['Casa Laurel', 'Tapas bar', 'Restaurants', 'Madrid weekend'],
    ['Duna Beach', 'Beach', 'Beaches', 'Lisbon trip'],
    ['Estrela Garden', 'Garden', 'Parks & Nature', 'Lisbon trip'],
    ['Finca Verde', 'Restaurant', '', 'Madrid weekend'],
    ['Jasmine Coffee', 'Café', '', 'Madrid weekend'],
    ['Lago Museum', 'Museum', '', 'Lisbon trip'],
    ['Luna Espresso', '', '', 'Lisbon trip'],
    ['Maré Bakery', 'Bakery', '', 'Lisbon trip'],
    ['Olive Grove', 'Park', '', 'Madrid weekend'],
    ['Terra Coffee', 'Café', '', 'Lisbon trip'],
  ];
  const places = examples.map(([name, sourceCategory, category, list], index) => makePlace({
    name, sourceCategory, category, lists: [list], city: list.startsWith('Madrid') ? 'Madrid' : 'Lisbon',
    mapsUrl: 'https://maps.google.com/?cid=' + (100 + index),
    rating: [4.6, 4.8, 4.7, 4.5][index % 4], reviewCount: 1234 - index * 89,
  }));
  return { places, categories: places.slice(0, 6).map(place => place.category), importHistory: [] };
}

test('US English archive, category preview, map consent and language change preserve the route', async () => {
  for (const [width, height] of [[640, 740], [1280, 800]]) {
    const { tab, context, errors } = await open(width, height, sampleArchive(), 'en-US');
    assert.equal(await tab.locator('html').getAttribute('lang'), 'en-US');
    assert.equal(await tab.innerText('#view-title'), 'All places');
    await look(tab, 'archive-en-' + width);
    await tab.click('#show-map');
    await tab.waitForSelector('#map-consent');
    assert.match(await tab.innerText('#map-consent'), /OpenFreeMap/);
    await tab.click('#show-list');
    await tab.click('[data-view="uncategorized"]');
    await tab.click('#categorize-page');
    await tab.waitForSelector('#suggestions-dialog[open]');
    assert.equal(await tab.innerText('#suggestions-title'), 'Categorize');
    await look(tab, 'preview-en-' + width);
    await tab.keyboard.press('Escape');
    await tab.click('[data-view="all"]');
    await tab.click('#export-places');
    await tab.waitForSelector('#export-dialog[open]');
    await look(tab, 'export-en-' + width);
    await tab.keyboard.press('Escape');
    await tab.click('[data-view="uncategorized"]');
    await tab.selectOption('#language', 'tr');
    await tab.waitForSelector('html[lang="tr"] #categorize-bar:not([hidden])');
    assert.equal(await tab.innerText('#view-title'), 'Kategorisiz');
    assert.equal(await tab.locator('#places-body tr').count(), 7);
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('Turkish archive and dialogs show localized defaults with the original list names', async () => {
  const data = sampleArchive();
  const types = ['Kahve dükkanı', 'Sanat galerisi', 'Fırın', 'Tapas bar', 'Plaj', 'Bahçe',
    'Restoran', 'Kafe', 'Müze', '', 'Fırın', 'Park', 'Kafe'];
  data.places.forEach((place, i) => {
    place.sourceCategory = types[i];
    place.lists = [place.lists[0].startsWith('Madrid') ? 'Madrid gezisi' : 'Lizbon gezisi'];
    if (place.category) place.categoryReview = 'kept';
  });
  const { tab, context, errors } = await open(1360, 800, data, 'tr-TR');
  try {
    assert.equal(await tab.innerText('#view-title'), 'Tüm yerler');
    assert.equal(await tab.locator('.category-text').first().textContent(), 'Kafeler');
    assert.match(await tab.locator('#places-body tr').first().innerText(), /Madrid gezisi/);
    await look(tab, 'archive-tr');
    await tab.click('[data-view="uncategorized"]');
    await tab.click('#categorize-page');
    await tab.waitForSelector('#suggestions-dialog[open]');
    assert.equal(await tab.innerText('#suggestions-title'), 'Kategorilere ayır');
    await look(tab, 'categories-tr');
    await tab.keyboard.press('Escape');
    await tab.click('[data-view="all"]');
    await tab.click('#export-places');
    await tab.waitForSelector('#export-dialog[open]');
    await look(tab, 'export-tr');
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('discovery and planning fit both languages, stay local and download a calendar event', async () => {
  const data = sampleArchive();
  const now = Date.now();
  for (const [index, place] of data.places.entries()) {
    place.country = place.city === 'Madrid' ? 'ES' : 'PT';
    place.latitude = (place.city === 'Madrid' ? 40.41 : 38.71) + index * 0.0007;
    place.longitude = place.city === 'Madrid' ? -3.70 : -9.13;
    place.savedAt = now - (index + 2) * 35 * 86400000;
    if (place.category) place.categoryReview = 'kept';
  }
  data.places[3].name = 'Casa Laurel Restaurante y Cocina de Temporada';
  data.places[3].visitStatus = 'planned';
  for (const locale of ['en-US', 'tr-TR']) {
    const language = locale === 'en-US' ? 'en' : 'tr';
    for (const [width, height] of [[390, 844], [800, 700], [1440, 1000]]) {
      const { tab, context, errors } = await open(width, height, data, locale);
      try {
        const requests = [];
        tab.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
        await tab.click('[data-view="discover"]');
        await tab.waitForSelector('#discover-picks article');
        assert.equal(await tab.innerText('#view-title'), language === 'en' ? 'For you' : 'Sana özel');
        assert.equal(await tab.locator('#discover-picks article').count(), 3);
        assert.match(await tab.locator('#discover-area option:checked').textContent(), /Lisbon|Lizbon|Madrid/);
        const madrid = await tab.locator('#discover-area option').evaluateAll(options => options.find(option => option.textContent.includes('Madrid')).value);
        await tab.selectOption('#discover-area', madrid);
        await look(tab, `discover-${language}-${width}`);
        await tab.locator('#discover-pair [data-action="open-plan"]').click();
        await tab.waitForSelector('#plan-dialog[open]');
        assert.equal(await tab.innerText('#plan-title'), language === 'en' ? 'Plan & share' : 'Planla ve paylaş');
        await tab.waitForFunction(() => document.getElementById('plan-qr').complete && document.getElementById('plan-qr').naturalWidth > 0);
        assert.match(await tab.getAttribute('#plan-qr', 'alt'), language === 'en' ? /QR code/ : /QR kodu/);
        assert.equal(await tab.inputValue('#plan-duration'), '120');
        await look(tab, `plan-${language}-${width}`);
        const downloaded = tab.waitForEvent('download');
        await tab.locator('#plan-form button[type="submit"]').click();
        const file = await downloaded;
        assert.match(file.suggestedFilename(), /\.ics$/);
        const calendar = await readFile(await file.path(), 'utf8');
        assert.match(calendar, /BEGIN:VEVENT/);
        assert.match(calendar.replaceAll('\r\n ', ''), /travelmode=walking/);
        await tab.keyboard.press('Escape');
        await tab.waitForSelector('#plan-dialog:not([open])', { state: 'attached' });
        assert.deepEqual(requests, [], 'Discovery or a plan made a network request');
        if (width === 1440) {
          await tab.selectOption('#language', language === 'en' ? 'tr' : 'en-US');
          await tab.waitForSelector(`html[lang="${language === 'tr' ? 'en-US' : 'tr'}"] #discover-picks article`);
          assert.match(tab.url(), /#\/kesfet\?/);
          assert.deepEqual(await hoverProblems(tab), []);
          if (language === 'en') {
            await tab.goto(url + 'extension/archive.html' + new URL(tab.url()).hash);
            await tab.waitForSelector('#discover-picks article');
            await tab.locator('#discover-picks [data-action="open-plan"]').first().click();
            await tab.waitForFunction(() => document.getElementById('plan-qr').naturalWidth > 0);
            assert.match(await tab.getAttribute('#plan-qr', 'src'), /^data:image\/gif;base64,/);
          }
        }
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
  }
});

test('English popup fits and shares the archive language', async () => {
  const context = await browser.newContext({ viewport: { width: 340, height: 600 }, locale: 'en-US', reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    globalThis.chrome = {
      tabs: { query: async () => [{ id: 1, url: 'https://www.google.com/maps/' }] },
      runtime: { onMessage: { addListener(fn) { globalThis.signal = fn; } }, sendMessage: async () => ({}) },
      storage: { session: { onChanged: { addListener() {} } } },
    };
  });
  const popup = await context.newPage();
  await popup.goto(url + 'extension/popup.html');
  await popup.waitForSelector('body[data-context="maps"]');
  assert.equal(await popup.innerText('#capture'), 'Import list');
  assert.equal(await popup.locator('#extra-types').count(), 0);
  assert.ok(await popup.isDisabled('#capture') && await popup.isDisabled('#capture-all'));
  const signal = state => popup.evaluate(state => globalThis.signal({ type: 'maps-panel', state }, { tab: { id: 1 } }), state);
  await signal('list');
  assert.ok(await popup.isEnabled('#capture') && await popup.isDisabled('#capture-all'));
  await signal('lists');
  assert.ok(await popup.isDisabled('#capture') && await popup.isEnabled('#capture-all'));
  assert.equal(await popup.locator('#language').evaluate(select => parseFloat(getComputedStyle(select).paddingRight)), 32);
  await popup.locator('body').screenshot({ path: output + 'popup-en.png' });
  assert.deepEqual(await problems(popup), []);
  const archiveTab = await context.newPage();
  await archiveTab.goto(url);
  await archiveTab.waitForSelector('html[lang="en-US"] #welcome:not([hidden])');
  await popup.selectOption('#language', 'tr');
  await archiveTab.waitForSelector('html[lang="tr"] #welcome:not([hidden])');
  await popup.waitForSelector('html[lang="tr"] body[data-context="maps"]');
  await signal('lists');
  assert.equal(await popup.innerText('#capture-all'), 'Tüm listeleri aktar');
  assert.ok(await popup.isDisabled('#capture') && await popup.isEnabled('#capture-all'));
  await popup.locator('body').screenshot({ path: output + 'popup-tr.png' });
  await popup.goto(url);
  await popup.waitForSelector('#welcome:not([hidden])');
  assert.equal(await popup.locator('#language').inputValue(), 'tr');
  await context.close();
});

test('both popup languages stay usable across capture, stop, draft, error and receipt states', async () => {
  for (const locale of ['tr-TR', 'en-US']) {
    const context = await browser.newContext({ viewport: { width: 340, height: 480 }, locale, reducedMotion: 'reduce' });
    await context.addInitScript(() => {
      globalThis.chrome = {
        tabs: { query: async () => [{ id: 1, url: 'https://www.google.com/maps/' }] },
        runtime: { onMessage: { addListener(fn) { globalThis.signal = fn; } }, sendMessage: async () => ({}) },
        storage: { session: { onChanged: { addListener(callback) { globalThis.emitStatus = callback; } } } },
      };
    });
    const popup = await context.newPage();
    const errors = [];
    popup.on('pageerror', error => errors.push(error.message));
    await popup.goto(url + 'extension/popup.html');
    await popup.waitForSelector('body[data-context="maps"]');
    const { captureKey } = await import('../../extension/context.mjs');
    const state = status => popup.evaluate(([key, newValue]) => globalThis.emitStatus({ [key]: { newValue } }), [captureKey, status]);
    const check = async name => {
      assert.deepEqual(await problems(popup), [], locale + name);
      assert.deepEqual(await hoverProblems(popup), [], locale + name);
      await popup.screenshot({ path: output + 'popup-' + locale + '-' + name + '.png', fullPage: true });
    };
    await check('start');
    assert.equal(await popup.innerText('#capture-all'), locale === 'tr-TR' ? 'Tüm listeleri aktar' : 'Import all lists');
    await state({ phase: 'running', stage: 'lists', name: 'Third list', batch: { total: 15, completed: 2, added: 130 } });
    await check('queue');
    assert.equal(await popup.isVisible('#capture-all'), false);
    await state({ phase: 'running', found: 0 });
    await popup.click('#stop');
    assert.equal(await popup.evaluate(() => document.activeElement.id), 'stop-keep');
    await popup.keyboard.press('Escape');
    assert.equal(await popup.evaluate(() => document.activeElement.id), 'stop');
    await state({ phase: 'running', name: 'Sample list', found: 15, expected: 71, canPause: true });
    await popup.click('#stop');
    await check('stop');
    await popup.click('#stop-keep');
    await state({ phase: 'paused', canResume: true, found: 15, expected: 71 });
    await popup.click('#discard');
    await check('discard');
    await popup.keyboard.press('Escape');
    assert.equal(await popup.evaluate(() => document.activeElement.id), 'discard');
    await state({ phase: 'error', message: 'Liste sekmesine erişilemedi.' });
    await check('error');
    await state({ phase: 'partial', name: 'Sample list', rejected: true, expected: 20, found: 29 });
    assert.equal(await popup.innerText('#capture'), locale === 'tr-TR' ? 'Yeniden dene' : 'Try again');
    await check('retry');
    await state({ phase: 'partial', name: 'LongList'.repeat(10), found: 29, expected: 40, added: 11,
      duplicates: 2, merged: 16, pending: 2, suggested: 12, attention: true,
      coverage: { total: 29, incomplete: 7, missing: { coordinates: 6, rating: 1 } } });
    await popup.click('#status-coverage-title');
    await check('receipt');
    await popup.locator('#archive').scrollIntoViewIfNeeded();
    assert.ok(await popup.locator('#archive').evaluate(button => button.getBoundingClientRect().bottom <= innerHeight));
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('compact sidebar, keyboard navigation and a small viewport preserve category context', async () => {
  for (const [width, height] of [[640, 560], [1024, 540]]) {
    const { tab, context, errors } = await open(width, height, archive(), 'en-US');
    assert.equal(await tab.locator('#category-nav button').count(), 8);
    await tab.focus('#category-toggle');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.locator('#category-nav button').count(), categories.length);
    await tab.click('#category-nav [data-name="' + longCategory + '"]');
    await tab.click('#category-toggle');
    assert.equal(await tab.locator('#category-nav [aria-current]').getAttribute('data-name'), longCategory);
    await tab.click('#show-map');
    await tab.waitForSelector('#map-consent');
    await tab.click('#show-list');
    await tab.click('[data-view="uncategorized"]');
    await tab.goBack();
    await tab.waitForSelector('#category-nav [aria-current]');
    await look(tab, 'compact-' + width);
    await tab.goForward();
    await tab.waitForSelector('#categorize-bar:not([hidden])');
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('the real map draws a single emoji and opens its card without sending place data', async () => {
  const cafe = makePlace({ name: 'Test Coffee', latitude: 40, longitude: -3, category: 'Kafeler' });
  const { tab, context, errors } = await open(1100, 760, { places: [cafe], categories: ['Kafeler'], importHistory: [] });
  const external = [];
  await context.route(/^https:/, async route => {
    const target = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (target.host === 'cdn.jsdelivr.net') {
      const file = target.pathname.split('/').pop();
      return route.fulfill({ path: fileURLToPath(new URL('vendor/maplibre-gl/' + file, root)), headers, contentType: types[extname(file)] });
    }
    external.push(target.href);
    if (target.pathname === '/styles/positron') {
      return route.fulfill({ headers, json: { version: 8, sources: {}, layers: [], glyphs: 'https://tiles.openfreemap.org/{fontstack}/{range}.pbf' } });
    }
    return route.abort();
  });
  const rendered = [];
  tab.on('console', message => { if (message.type() === 'error') rendered.push(message.text()); });
  await tab.evaluate(() => {
    const originalFetch = globalThis.fetch;
    globalThis.requested = [];
    globalThis.fetch = (input, options) => {
      globalThis.requested.push(String(input));
      return originalFetch(input, options);
    };
    const draw = OffscreenCanvasRenderingContext2D.prototype.fillText;
    globalThis.badges = [];
    OffscreenCanvasRenderingContext2D.prototype.fillText = function (...args) {
      globalThis.badges.push(args[0]);
      return draw.apply(this, args);
    };
  });
  try {
    await tab.click('#show-map');
    await tab.click('[data-action="allow-map"]');
    await tab.waitForFunction(() => globalThis.badges.includes('☕'), null, { timeout: 10000 });
    const canvas = tab.locator('#map-canvas canvas').first();
    for (let tryPin = 0; tryPin < 10 && !await tab.locator('.map-card-title').isVisible(); tryPin++) {
      await canvas.click();
      await tab.waitForTimeout(250);
    }
    assert.equal(await tab.locator('.map-card-title').textContent({ timeout: 2000 }), cafe.name);
    await tab.screenshot({ path: output + 'map-pin.png' });
    const styles = await tab.evaluate(() => requested.filter(value => value.startsWith('https://tiles.')));
    assert.deepEqual(styles, ['https://tiles.openfreemap.org/styles/positron']);
    assert.deepEqual(external, styles);
    assert.deepEqual(errors, []);
  } catch (error) {
    throw Error(JSON.stringify({ errors, rendered, external, error: error.message }));
  } finally { await context.close(); }
});

test('Maps navigation in Chromium reads structured rows and skips menu and place controls', async () => {
  const tab = await browser.newPage();
  await tab.route(url + 'panel', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await tab.goto(url + 'panel');
  await tab.setContent('<nav><button aria-pressed="true">Saved</button><button aria-label="Kaydedildi"></button></nav><main></main>');
  await tab.addScriptTag({ content: await readFile(new URL('extension/maps-capture.js', root), 'utf8') });
  const answer = await tab.evaluate(async () => {
    const main = document.querySelector('main');
    let unexpected = 0;
    document.querySelector('[aria-pressed]').onclick = () => unexpected++;
    let returns = 0;
    let closes = 0;
    const saved = document.querySelector('[aria-label]');
    saved.onclick = function showLists() {
      saved.hidden = true;
      main.innerHTML = '<button role="tab" aria-selected="true">Listeler</button><button>Yeni liste</button>' +
        ['Breakfast', 'Day trips', 'Starred'].map((name, i) =>
          '<div role="listitem"><button class="SMP2wb" aria-label="' + name + '"></button><div class="fontTitleMedium">' + name +
          '</div><div class="fontBodyMedium">' + ['Gizli ·40 yer', 'Paylaşılan ·0 yer', 'Gizli'][i] +
          '</div><button aria-haspopup="menu">More</button></div>').join('');
      main.querySelectorAll('[aria-haspopup]').forEach(button => button.onclick = () => unexpected++);
      main.querySelectorAll('.SMP2wb').forEach(button => button.onclick = () => {
        const title = button.getAttribute('aria-label');
        main.innerHTML = '<button aria-label="Geri"></button><h1 data-list-title>' + title + '</h1><h2 data-list-count="0"></h2>';
        main.querySelector('button').onclick = () => {
          returns++;
          if (document.querySelector('[data-place-details]')) unexpected++;
          showLists();
        };
        if (title === 'Day trips') {
          history.pushState({}, '', '/maps/place/Point');
          main.insertAdjacentHTML('afterend', '<main data-place-details><h1>Point</h1><button aria-label="Close"></button></main>');
          document.querySelector('[aria-label="Close"]').onclick = event => {
            closes++;
            event.target.parentElement.remove();
          };
        }
      });
    };
    const api = globalThis.placesVaultMaps;
    const names = await api.savedLists('scan', '');
    const opened = [];
    for (const name of names) if (await api.savedLists('open', name)) opened.push(api.listName());
    return { names, opened, unexpected, returns, closes };
  });
  const names = ['Breakfast', 'Day trips', 'Starred'];
  assert.deepEqual(answer, { names, opened: names, unexpected: 0, returns: 2, closes: 1 });
  await tab.close();
});

test('switching languages shows confirmed categories across views without creating a second folder', async () => {
  const places = [
    makePlace({ name: 'Ada', category: 'Restoranlar', categoryReview: 'kept', sourceCategory: 'Türk restoranı' }),
    makePlace({ name: 'Bora', category: 'Trips' }),
    makePlace({ name: 'Cem', sourceCategory: 'Pizzeria' }),
  ];
  const { tab, context, errors } = await open(1100, 760, { places, categories: ['Trips', 'Restoranlar'] }, 'en-US');
  const folder = tab.locator('#category-nav [data-name="Restoranlar"]');
  assert.equal(await folder.locator('.nav-text').innerText(), 'Restaurants');
  assert.equal(await tab.locator('.category-text').first().textContent(), 'Restaurants');
  await tab.locator('.category-pick').first().click();
  assert.equal(await tab.inputValue('#category-name'), 'Restaurants');
  await tab.keyboard.press('Escape');
  await tab.keyboard.press('Escape');
  await tab.waitForSelector('#category-dialog', { state: 'hidden' });
  await tab.click('[data-view="uncategorized"]');
  await tab.click('#categorize-page');
  assert.equal(await tab.locator('[data-plan-name]').first().inputValue(), 'Restaurants');
  await tab.click('#suggestions-save');
  await tab.waitForSelector('#suggestions-dialog:not([open])', { state: 'attached' });
  await folder.click();
  assert.equal(await tab.innerText('#view-title'), 'Restaurants');
  assert.equal(await tab.locator('#places-body tr').count(), 2);
  assert.equal(await tab.locator('#category-nav button').count(), 2);
  await tab.selectOption('#language', 'tr');
  await tab.waitForSelector('html[lang="tr"] #category-nav [aria-current]');
  assert.equal(await tab.innerText('#view-title'), 'Restoranlar');
  assert.equal(await tab.locator('#category-nav button').count(), 2);
  assert.deepEqual(errors, []);
  await context.close();
});

test('seven Saved lists survive a late route and a remounted single dropped pin in Chromium', async () => {
  const tab = await browser.newPage();
  try {
    await tab.route(url + 'seven', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
    await tab.goto(url + 'seven');
    await tab.addScriptTag({ content: await readFile(new URL('extension/maps-capture.js', root), 'utf8') });
    const output = await tab.evaluate(async () => {
      const reader = globalThis.placesVaultMaps;
      const names = ['Tea', 'Coffee', 'Favoriler', 'Trips', 'Hikes', 'Museums', 'Beach'];
      const signals = [];
      globalThis.chrome = { runtime: { id: 'fixture', sendMessage: async message => signals.push(message.state) } };
      let requests = 0;
      globalThis.fetch = async address => {
        requests++;
        const list = [['pin3']];
        list[8] = [[null, [null, null, null, null, null, [null, null, 41, 12]], 'İşaretli yer']];
        list[12] = 1;
        return new Response(JSON.stringify([list]));
      };
      function overview() {
        history.replaceState(null, '', '/maps/@1,2,3z?authuser=2');
        document.body.innerHTML = '<main><button role="tab" aria-selected="true">Listeler</button>' +
          names.map(name => '<div role="listitem"><button class="SMP2wb"></button><div>' + name +
            '</div><div>Gizli · ' + (name === 'Favoriler' ? 1 : 0) + ' yer</div></div>').join('') + '</main>';
        document.querySelectorAll('.SMP2wb').forEach((button, index) => {
          button.onclick = () => {
            const pin = index === 2;
            document.body.innerHTML = '<button aria-label="Geri">Back</button><main><h1 data-list-title>' + names[index] +
              '</h1><h2 data-list-count="' + Number(pin) + '"></h2>' +
              (pin ? '<section data-list-scroll><article class="BsJqK"><a class="rZF81c" href="/maps/place/Point">İşaretli yer</a></article></section>' : '') + '</main>';
            document.querySelector('button').onclick = overview;
            setTimeout(() => history.replaceState(null, '', '/maps/@1,2,3z/data=!11m2!2spin' + (index + 1) + '!3e1?authuser=2'), 320);
          };
        });
      }
      const initial = reader.watchPanel();
      overview();
      const ready = reader.watchPanel();
      const found = await reader.savedLists('scan', '');
      const receipts = [];
      for (const name of found) {
        if (!await reader.savedLists('open', name)) throw Error('Failed to open ' + name);
        const state = reader.watchPanel();
        reader.start('read', null, name);
        if (name === 'Favoriler') {
          const main = document.querySelector('main');
          main.replaceWith(main.cloneNode(true));
        }
        let result;
        for (let i = 0; i < 100 && !result; i++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          result = reader.status('read').result;
        }
        if (!result || result.error) throw Error(name + ' ' + JSON.stringify(result));
        receipts.push([result.name, result.listId, result.rows.length, state, result.rows[0]?.latitude ?? null]);
      }
      return { initial, ready, requests, receipts, last: signals.at(-1) };
    });
    assert.equal(output.initial, 'none');
    assert.equal(output.ready, 'lists');
    assert.equal(output.last, 'list');
    assert.equal(output.requests, 1);
    assert.deepEqual(output.receipts, ['Tea', 'Coffee', 'Favoriler', 'Trips', 'Hikes', 'Museums', 'Beach']
      .map((name, i) => [name, 'pin' + (i + 1), i === 2 ? 1 : 0, 'list', i === 2 ? 41 : null]));
  } finally { await tab.close(); }
});

test('tag suggestions are local, bilingual, keyboard accessible and fit small screens', async () => {
  for (const [width, locale, tag] of [[390, 'tr-TR', 'Köpek parkı'], [1280, 'en-US', 'Dog park']]) {
    const places = [makePlace({ name: 'Alba', sourceCategory: 'Parque canino' })];
    const { tab, context, errors } = await open(width, 800, { places, categories: [] }, locale);
    const requests = [];
    tab.on('request', request => requests.push(request.url()));
    await tab.click('#places-body tr:first-child .place-name');
    const chip = tab.locator('.tag-suggestion');
    assert.equal(await chip.innerText(), '+ ' + tag);
    await chip.focus();
    await look(tab, 'tag-' + locale);
    assert.ok(await tab.locator('#place-category').evaluate(input => {
      const style = getComputedStyle(input);
      const canvas = document.createElement('canvas').getContext('2d');
      canvas.font = style.font;
      return canvas.measureText(input.placeholder).width <= input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    }), 'The category hint should fit before the chevron');
    const rows = await tab.locator('#place-form .dialog-footer button').evaluateAll(buttons => buttons.map(button => button.offsetTop));
    assert.equal(new Set(rows).size, 1, 'Keep the three actions together');
    await chip.press('Enter');
    assert.equal(await tab.inputValue('[name="personalTags"]'), tag);
    await tab.click('#place-form [type="submit"]');
    await tab.waitForSelector('#place-dialog', { state: 'hidden' });
    await tab.click('#places-body tr:first-child .place-name');
    assert.equal(await tab.inputValue('[name="personalTags"]'), tag);
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    await context.close();
  }
});
