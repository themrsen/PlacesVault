import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { setGlobals } from './helpers/environment.mjs';
import { fakeBounds, fakeMapLibrary, fakeMapNetwork, useMapRuntime } from './helpers/fake-map.mjs';
import { areaText, areaValue, inMapArea, loadMapLibrary, mapArea, mapBounds, mapLibraryCdn, mapLibraryFiles, mapLibraryVersion, mapPoints, mapRuntime, mapStyleUrl, openPlaceMap, worldZoom } from '../src/map-view.mjs';

const vendor = new URL('../vendor/maplibre-gl/', import.meta.url);
const quiet = { credentials: 'omit', referrerPolicy: 'no-referrer' };

function page(t, url = 'https://placesvault.test/') {
  const { window } = new JSDOM('<!doctype html><html><head></head><body><div id="map"></div></body></html>', { url });
  t.after(() => window.close());
  setGlobals(t, { document: window.document, CSSStyleSheet: window.CSSStyleSheet });
  return window.document;
}

test('the hashes the single file checks belong to the MapLibre files the extension carries', async () => {
  for (const [file, integrity] of Object.values(mapLibraryFiles)) {
    const content = await readFile(new URL(file, vendor));
    assert.equal(`sha384-${createHash('sha384').update(content).digest('base64')}`, integrity, file);
  }
  assert.match(await readFile(new URL('maplibre-gl.mjs', vendor), 'utf8'), new RegExp(`v${mapLibraryVersion.replaceAll('.', '\\.')}/LICENSE`));
  assert.match(await readFile(new URL('LICENSE.txt', vendor), 'utf8'), /Redistribution and use in source and binary forms/);
  assert.equal(mapLibraryCdn, `https://cdn.jsdelivr.net/npm/maplibre-gl@${mapLibraryVersion}/dist/`);
});

test('places with a position become points, and the box around them takes the short way across the 180th meridian', () => {
  const points = mapPoints([
    { id: 'madrid', latitude: 40.4, longitude: -3.7 }, { id: 'athens', latitude: 38, longitude: 23.7 },
    { id: 'unplaced', latitude: null, longitude: null }, { id: 'broken', latitude: 95, longitude: 0 },
  ]);
  assert.deepEqual(points.features, [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [-3.7, 40.4] }, properties: { id: 'madrid' } },
    { type: 'Feature', geometry: { type: 'Point', coordinates: [23.7, 38] }, properties: { id: 'athens' } },
  ]);
  assert.equal(points.missing, 2);
  assert.deepEqual(mapBounds(points), [[-3.7, 38], [23.7, 40.4]]);
  assert.equal(mapBounds(mapPoints([])), null);
  const one = mapPoints([{ id: 'one', latitude: 1, longitude: 2 }, { id: 'same', latitude: 1, longitude: 2 }]);
  assert.deepEqual(mapBounds(one), [[2, 1], [2, 1]]);
  const pacific = mapPoints([{ id: 'fiji', latitude: -17, longitude: 178 }, { id: 'samoa', latitude: -13, longitude: -172 }, { id: 'tonga', latitude: -21, longitude: -175 }]);
  assert.deepEqual(mapBounds(pacific), [[178, -21], [188, -13]]);
});

test('the default loader and network are the browser’s own', async t => {
  assert.equal((await mapRuntime.importModule('data:text/javascript,export default 7')).default, 7);
  setGlobals(t, { fetch: async (url, options) => ({ url, options }) });
  assert.deepEqual(await mapRuntime.fetchFile('https://placesvault.test/style', quiet), { url: 'https://placesvault.test/style', options: quiet });
});

test('the extension runs MapLibre from its own files', async t => {
  const document = page(t, 'chrome-extension://fixture/extension/archive.html');
  const library = fakeMapLibrary();
  const imported = [];
  useMapRuntime(t, { importModule: async url => { imported.push(url); return library; } });
  assert.equal(await loadMapLibrary('chrome-extension://fixture/vendor/maplibre-gl/'), library);
  assert.deepEqual(imported, ['chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl.mjs']);
  assert.equal(library.workerUrl, 'chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl-worker.mjs');
  const link = document.head.querySelector('link');
  assert.equal(link.rel, 'stylesheet');
  assert.equal(link.href, 'chrome-extension://fixture/vendor/maplibre-gl/maplibre-gl.css');
});

test('the single file fetches the pinned files with their hashes and runs them from memory', async t => {
  const document = page(t);
  const library = fakeMapLibrary();
  const imported = [];
  const objects = [];
  setGlobals(t, { URL: class extends URL { static createObjectURL(blob) { objects.push(blob); return `blob:test/${objects.length}`; } } });
  const network = fakeMapNetwork({ 'maplibre-gl.css': { body: '.maplibregl-map { overflow: hidden; }' } });
  useMapRuntime(t, { fetchFile: network.fetchFile, importModule: async url => { imported.push(url); return library; } });
  assert.equal(await loadMapLibrary(null), library);
  assert.deepEqual(network.requests, Object.values(mapLibraryFiles).map(([file, integrity]) => ({ url: `${mapLibraryCdn}${file}`, options: { integrity, ...quiet } })));
  assert.deepEqual(imported, ['blob:test/1']);
  assert.equal(library.workerUrl, 'blob:test/2');
  assert.equal(objects[0].type, 'text/javascript');
  assert.equal(await objects[1].text(), `/* ${mapLibraryCdn}maplibre-gl-worker.mjs */`);
  assert.deepEqual(document.adoptedStyleSheets.map(sheet => sheet.cssRules[0].cssText), ['.maplibregl-map { overflow: hidden; }']);

  useMapRuntime(t, { fetchFile: fakeMapNetwork({ 'maplibre-gl-worker.mjs': { ok: false, status: 404 } }).fetchFile });
  await assert.rejects(loadMapLibrary(null), /maplibre-gl-worker\.mjs could not be fetched \(404\)/);
});

test('the map draws the places, opens their cards and follows the list', async t => {
  const document = page(t);
  const container = document.getElementById('map');
  const network = fakeMapNetwork();
  useMapRuntime(t, { fetchFile: network.fetchFile });
  const library = fakeMapLibrary();
  const asked = [];
  const describe = ids => {
    asked.push(ids);
    const card = document.createElement('p');
    card.textContent = ids.join(', ');
    return card;
  };
  const view = await openPlaceMap(library, container, describe);
  const [map] = library.maps;
  assert.deepEqual(network.requests, [{ url: mapStyleUrl, options: quiet }]);
  assert.equal(map.options.container, container);
  assert.equal(map.options.style.version, 8);
  assert.equal(map.options.locale['Map.Title'], 'Harita');
  assert.equal(map.options.dragRotate, false);
  assert.deepEqual(map.rotation, ['touch', 'keyboard']);
  assert.ok(map.controls[0].control instanceof library.NavigationControl);
  assert.deepEqual([map.controls[0].control.options, map.controls[0].position], [{ showCompass: false }, 'top-right']);
  // A box that is not laid out yet allows the whole world; a wide one never shows the world twice side by side.
  assert.equal(map.options.minZoom, 0);
  Object.defineProperty(container, 'clientWidth', { configurable: true, value: 2048 });
  await map.fire('resize');
  assert.equal(map.minZoom, 2);

  const places = [{ id: 'a', latitude: 40, longitude: -3 }, { id: 'b', latitude: 41, longitude: -4 }];
  // Points that arrive before the map has loaded wait for it.
  view.show(mapPoints(places));
  assert.equal(map.sources.size, 0);
  await map.fire('load');
  assert.deepEqual(map.layers.map(layer => layer.id), ['place-clusters', 'place-cluster-count', 'place-points', 'place-emoji']);
  assert.deepEqual(map.layers[1].layout['text-font'], ['Test Sans']);
  const source = map.getSource('places');
  assert.deepEqual([source.options.cluster, source.options.clusterMaxZoom], [true, 14]);
  assert.equal(source.data.features.length, 2);
  assert.deepEqual(map.fits, [{ bounds: [[-4, 40], [-3, 41]], options: { padding: 48, maxZoom: 14, duration: 0 } }]);

  // The same places again, as after an edit, keep the map where the person moved it.
  view.show(mapPoints(places));
  assert.equal(map.fits.length, 1);

  const [a, b] = mapPoints(places).features;
  await map.fire('click', 'place-points', { features: [a, a, b] });
  assert.deepEqual(asked, [['a', 'b']]);
  assert.deepEqual(map.popups[0].at, [-3, 40]);
  assert.equal(container.textContent, 'a, b');
  await map.fire('click', 'place-points', { features: [b] });
  assert.equal(map.popups[0].removed, true);
  assert.equal(container.textContent, 'b');

  // A different set of places closes the card and brings the new ones into sight; no places leave the map as it is.
  view.show(mapPoints([places[0]]));
  assert.equal(map.popups[1].removed, true);
  assert.equal(map.fits.length, 2);
  view.show(mapPoints([]));
  assert.equal(map.fits.length, 2);
  assert.equal(source.data.features.length, 0);

  const cluster = { properties: { cluster_id: 5 }, geometry: { coordinates: [1, 2] } };
  map.clusterZoom = async id => (id === 5 ? 12 : 0);
  await map.fire('click', 'place-clusters', { features: [cluster] });
  assert.deepEqual(map.eases, [{ center: [1, 2], zoom: 12 }]);
  // Places at one spot never part, so their group opens a card that lists them.
  map.clusterZoom = async () => 15;
  map.clusterLeaves = async (id, limit, offset) => (id === 5 && limit === Infinity && offset === 0 ? [a, b] : []);
  await map.fire('click', 'place-clusters', { features: [cluster] });
  assert.deepEqual(asked.at(-1), ['a', 'b']);
  assert.deepEqual(map.popups.at(-1).at, [1, 2]);
  map.clusterZoom = async () => { throw new Error('test cluster gone'); };
  await map.fire('click', 'place-clusters', { features: [cluster] });
  assert.equal(map.eases.length, 1);

  for (const layer of ['place-clusters', 'place-points']) {
    await map.fire('mouseenter', layer);
    assert.equal(map.canvas.style.cursor, 'pointer');
    await map.fire('mouseleave', layer);
    assert.equal(map.canvas.style.cursor, '');
  }
  view.resize();
  view.remove();
  assert.deepEqual([map.resized, map.removed], [1, true]);
});

test('a map that cannot start says why, and cluster numbers fall back to a common font', async t => {
  const document = page(t);
  const container = document.getElementById('map');
  const library = fakeMapLibrary();
  useMapRuntime(t, { fetchFile: fakeMapNetwork({ '/positron': { ok: false, status: 503 } }).fetchFile });
  await assert.rejects(openPlaceMap(library, container, () => null), /map style could not be fetched \(503\)/);
  useMapRuntime(t, { fetchFile: fakeMapNetwork().fetchFile });
  library.fail = true;
  await assert.rejects(openPlaceMap(library, container, () => null), /test WebGL unavailable/);
  library.fail = false;
  for (const style of [{ version: 8 }, { version: 8, layers: [{ id: 'water', type: 'fill' }, { id: 'road', layout: { 'line-cap': 'round' } }] }]) {
    useMapRuntime(t, { fetchFile: fakeMapNetwork({ '/positron': { body: style } }).fetchFile });
    await openPlaceMap(library, container, () => null);
    const map = library.maps.at(-1);
    await map.fire('load');
    assert.deepEqual(map.layers[1].layout['text-font'], ['Noto Sans Regular']);
  }
});

test('the lowest zoom fits one world into the map’s width', () => {
  assert.equal(worldZoom(0), 0);
  assert.equal(worldZoom(256), 0);
  assert.equal(worldZoom(512), 0);
  assert.equal(worldZoom(1024), 1);
  assert.ok(Math.abs(worldZoom(1272) - Math.log2(1272 / 512)) < 1e-9);
});

test('the area on screen becomes a box that holds places across the 180th meridian and survives the address', () => {
  assert.deepEqual(mapArea(fakeBounds(-3.71234, 40.3, -3.6, 40.5)), { west: -3.7123, south: 40.3, east: -3.6, north: 40.5 });
  assert.equal(mapArea(fakeBounds(-200, -80, 200, 80)), null, 'The whole world is no area');
  // A map moved east past the meridian reports west beyond 180; the box starts back inside the usual range.
  const pacific = mapArea(fakeBounds(170, -25, 195, -10));
  assert.deepEqual(pacific, { west: 170, south: -25, east: 195, north: -10 });
  assert.deepEqual(mapArea(fakeBounds(-190, -25, -165, -10)), { west: 170, south: -25, east: 195, north: -10 });
  assert.equal(inMapArea({ latitude: -17, longitude: 178 }, pacific), true);
  assert.equal(inMapArea({ latitude: -13, longitude: -172 }, pacific), true, 'West of the meridian counts past 180');
  assert.equal(inMapArea({ latitude: -13, longitude: -160 }, pacific), false);
  assert.equal(inMapArea({ latitude: 0, longitude: 178 }, pacific), false, 'North of the box');
  assert.equal(inMapArea({ latitude: -30, longitude: 178 }, pacific), false, 'South of the box');
  assert.equal(inMapArea({ latitude: null, longitude: null }, pacific), false);

  assert.equal(areaText(pacific), '170,-25,195,-10');
  assert.deepEqual(areaValue('170,-25,195,-10'), pacific);
  for (const broken of ['', '1,2,3', '1,2,3,x', '-181,0,10,10', '180,0,190,10', '10,0,10,10', '-170,0,190,10', '0,-91,10,10', '0,0,10,91', '0,10,10,10']) {
    assert.equal(areaValue(broken), null, broken);
  }
});

test('moving the map offers its area, and places narrowed to it leave the map where it is', async t => {
  const document = page(t);
  useMapRuntime(t, { fetchFile: fakeMapNetwork().fetchFile });
  const library = fakeMapLibrary();
  const moves = [];
  const view = await openPlaceMap(library, document.getElementById('map'), () => document.createElement('p'), area => moves.push(area));
  const [map] = library.maps;
  map.bounds = fakeBounds(-4, 40, -3, 41);
  await map.fire('moveend', null, {});
  assert.deepEqual(moves, [], 'The map fitting itself to places is not the person moving it');
  await map.fire('moveend', null, { originalEvent: {} });
  assert.deepEqual(moves, [{ west: -4, south: 40, east: -3, north: 41 }]);
  await map.fire('load');
  view.show(mapPoints([{ id: 'a', latitude: 40.5, longitude: -3.5 }, { id: 'b', latitude: 38, longitude: 23 }]));
  assert.equal(map.fits.length, 1);
  view.show(mapPoints([{ id: 'a', latitude: 40.5, longitude: -3.5 }]), true);
  assert.equal(map.fits.length, 1, 'An area search moved the map');
  assert.equal(map.getSource('places').data.features.length, 1);
});

test('single pins use local category sprites, keep click targets, and update in place', async t => {
  const container = page(t).getElementById('map');
  const library = fakeMapLibrary();
  useMapRuntime(t, fakeMapNetwork());
  const view = await openPlaceMap(library, container);
  const [map] = library.maps;
  const images = [];
  map.addImage = (...args) => images.push(args);
  const places = ['Tea', 'Tea', '', 'Other'].map((category, id) => ({ id, category, latitude: 41, longitude: id }));
  const points = mapPoints(places, name => name === 'Tea' ? '🍵' : '');
  assert.deepEqual(points.features.map(p => p.properties.icon), ['vault:🍵', 'vault:🍵', undefined, undefined]);
  assert.equal(mapPoints(places).features[0].properties.icon, undefined);
  view.show(points);
  await map.fire('load');
  let context = null;
  setGlobals(t, { OffscreenCanvas: class { getContext() { return context; } } });
  view.show(points);
  assert.equal(images.length, 0);
  context = { beginPath() {}, arc() {}, fill() {}, fillText(value) { this.value = value; }, getImageData() { return this.value; } };
  view.show(points);
  view.show(points);
  view.show(mapPoints(places, () => '☕'));
  assert.deepEqual(images, [['vault:🍵', '🍵', { pixelRatio: 2 }], ['vault:☕', '☕', { pixelRatio: 2 }]]);
  assert.equal(map.fits.length, 1);
  assert.deepEqual(map.layers.at(-1).filter, ['has', 'icon']);
});
