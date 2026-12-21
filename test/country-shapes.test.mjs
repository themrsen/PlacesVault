import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { decodeRings } from '../src/location.mjs';
import { buildShapes, encodeRings } from '../tools/country-shapes.mjs';

const square = (x, y, size) => [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]];
const feature = (properties, geometry) => ({ type: 'Feature', properties: { ISO_A2: 'XX', ISO_A2_EH: 'XX', ...properties }, geometry });
// Invented shapes: a country with a lake and a straight border full of extra points, a territory that belongs to
// another, one without a code, and shapes the tool leaves out.
const geojson = { type: 'FeatureCollection', features: [
  feature({ ISO_A2: 'CY', ISO_A2_EH: 'CY', NAME_TR: 'Kıbrıs' }, { type: 'Polygon', coordinates: [square(32, 34.6, 1)] }),
  feature({ ISO_A2: '-99', ISO_A2_EH: '-99', NAME_TR: 'Kuzey Kıbrıs Türk Cumhuriyeti' }, { type: 'Polygon', coordinates: [square(33, 35.1, 1)] }),
  feature({ ISO_A2: '-99', ISO_A2_EH: 'FR', NAME_TR: 'Fransa' }, { type: 'MultiPolygon', coordinates: [[
    [[2, 46], [2.5, 46], [3, 46], [3.5, 46.004], [4, 46], [4, 48], [3, 47.2], [2, 48], [2, 46]], square(2.5, 46.5, 0.5),
  ]] }),
  feature({ ISO_A2: '-99', ISO_A2_EH: '-99', NAME_TR: 'Test Bölgesi' }, { type: 'Polygon', coordinates: [square(10, 10, 1)] }),
  feature({ ISO_A2: '-99', ISO_A2_EH: '-99', NAME_TR: 'Deneme Bölgesi' }, { type: 'Polygon', coordinates: [square(12, 10, 1)] }),
  feature({ NAME_TR: 'Antarktika' }, { type: 'Polygon', coordinates: [square(0, -80, 5)] }),
  feature({ ISO_A2_EH: 'NK', NAME_TR: 'Nokta' }, { type: 'Polygon', coordinates: [square(5, 5, 0.001)] }),
  feature({ ISO_A2_EH: 'BO', NAME_TR: 'Boş' }, null),
] };

test('the border tool simplifies shapes, joins territories to their country, and its steps read back', () => {
  const shapes = buildShapes(geojson);
  assert.deepEqual(shapes.map(([code, name]) => [code, name]), [['CY', 'Kıbrıs'], ['', 'Deneme Bölgesi'], ['FR', 'Fransa'], ['', 'Test Bölgesi']]);
  const rings = shapes.map(([, , text]) => decodeRings(text).map(ring => [...ring]));
  assert.deepEqual(rings[0], [[32, 34.6, 33, 34.6, 33, 35.6, 32, 35.6], [33, 35.1, 34, 35.1, 34, 36.1, 33, 36.1]]);
  // Points on a straight border go; the bend in the middle stays, and so does the lake.
  assert.deepEqual(rings[2], [[2, 46, 4, 46, 4, 48, 3, 47.2, 2, 48], [2.5, 46.5, 3, 46.5, 3, 47, 2.5, 47]]);
  assert.deepEqual(decodeRings(encodeRings([[[-1, 0], [1, -40], [100000, 3]]])).map(ring => [...ring]), [[-0.01, 0, 0.01, -0.4, 1000, 0.03]]);
});

test('the border tool writes a module from the command line', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'placesvault-shapes-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const input = join(folder, 'countries.geojson');
  const output = join(folder, 'shapes.mjs');
  await writeFile(input, JSON.stringify(geojson));
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/country-shapes.mjs', input, output], { cwd: new URL('../', import.meta.url) });
  assert.match(stdout, /^4 countries, \d+ KB/);
  const { countryShapes } = await import(pathToFileURL(output));
  assert.deepEqual(countryShapes, buildShapes(geojson));
});

test('country ordering is independent of which unnamed-code territory comes first', () => {
  const shuffled = { ...geojson, features: [geojson.features[3], geojson.features[4], geojson.features[2], ...geojson.features.slice(0, 2)] };
  assert.deepEqual(buildShapes(shuffled), buildShapes(geojson));
});
