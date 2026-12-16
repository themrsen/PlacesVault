// Layout checks in a real browser: the single-file archive is opened at several window widths, with a full archive
// and with its windows open, and nothing may scroll sideways, overlap another control or be cut off at the edge.
// These are measurements, not picture comparisons, so fonts that differ between machines do not fail them.
// Run with `npm run test:layout`. CHROME_PATH points at a browser of your own; otherwise Playwright's Chromium is used.
// Each screen is also saved to test/layout/output/ to look at.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { makePlace } from '../../src/places.mjs';

const page = await readFile(new URL('../../PlacesVault.html', import.meta.url));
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
  server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page);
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

async function open(width, height, data = archive()) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'tr-TR', reducedMotion: 'reduce' });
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
  const windows = ['import', 'export', 'open-backup', 'open-health', 'open-history', 'help', 'add-category', 'ai-categorize', 'suggest-categories'];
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
