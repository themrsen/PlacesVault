import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setGlobals, until } from './helpers/environment.mjs';
import { zipFile } from './helpers/zip.mjs';

test('US English applies to suggestions, prompts, Takeout warnings and backup names', async t => {
  // Select the app locale before importing any module that uses it.
  setGlobals(t, { window: globalThis, localStorage: { getItem: () => 'en-US' } });
  const { makePlace, parseJson } = await import('../src/places.mjs');
  const { backupFileName } = await import('../src/backup.mjs');
  const { aiPromptParts, readAiAnswer, placeCodes } = await import('../src/ai-categorize.mjs');
  const { archive, map, notice } = await import('./helpers/archive.mjs');
  assert.equal(makePlace({ mapsUrl: map(2) }).name, 'Unnamed place');
  const starred = parseJson(JSON.stringify({ type: 'Feature', properties: { Title: 'Central' } }),
    'Saved Places.json', { starred: true });
  assert.deepEqual(starred.places[0].lists, ['Starred places']);
  const places = ['North', 'South', 'West', 'East'].map((name, i) =>
    makePlace({ name, sourceCategory: 'Dry cleaner', category: i < 3 ? 'Errands' : '' }));
  const vault = { places, categories: ['Errands'] };
  const id = places[3].id;
  assert.match(backupFileName(), /^PlacesVault-backup-/);
  assert.match(aiPromptParts(vault).parts[0], /Restaurants/);
  const code = placeCodes(places).byId.get(id);
  assert.equal(readAiAnswer(code + ' | Restaurants', vault).answers.get(id), 'Restaurants');

  const app = await archive(t, { vault, url: 'https://placesvault.test/#/kategorisiz' });
  const { $, window } = app;
  assert.equal($('view-title').textContent, 'Uncategorized');
  $('categorize-page').click();
  assert.match($('unsure-list').textContent, /Learned from your confirmed categories/);
  assert.equal($('unsure-list').querySelector('[data-place-check]').checked, false);
  window.dispatchEvent(new window.StorageEvent('storage', { key: 'placesvault:language', newValue: 'tr' }));
  assert.ok($('suggestions-dialog').open, 'Changing languages elsewhere must not discard a preview');
  app.close('suggestions-dialog');

  app.upload([zipFile([['Takeout/Saved/Weekend.csv', `Title,URL,Note,Tags,Comment\nLuna,${map(101)},,,`]])], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'No Takeout preview');
  assert.match($('takeout-missing').textContent, /Your starred places and reviews are missing/);
  app.close('takeout-dialog');
  Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw Error('Storage disabled'); } });
  app.input('language', 'tr');
  assert.match(notice(app), /save your language/);
  assert.equal($('language').value, 'en-US');
});
