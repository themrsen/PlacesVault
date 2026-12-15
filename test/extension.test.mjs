import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';

test('capture saves partial lists, checks excess readings, and identifies unseen legacy records', async () => {
  const place = makePlace({ name: 'Cafe', lists: ['Want to go'], mapsUrl: 'https://maps.google.com/?cid=1', note: 'Keep my note' });
  const local = new Map([['placesvault-v1', JSON.stringify({ places: [place], categories: [] })]]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: key => local.get(key), setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) },
  });
  let handler;
  let finishRequested = false;
  const destinations = [];
  let reportProgress;
  let reportFinished;
  const progress = new Promise(resolve => { reportProgress = resolve; });
  const nextReceipt = () => new Promise(resolve => { reportFinished = resolve; });
  const stoppedResult = { name: 'Gitmek istediğim yerler', key: 'test-list', listId: 'test-list', expected: 3, initialExpected: 3, limited: true, rows: [
    { name: 'Cafe', rating: '4,7', reviewCount: '1.003', sourceCategory: 'Kafe' }, { name: 'Park' },
  ] };
  let result = stoppedResult;
  globalThis.chrome = {
    runtime: {
      getURL: path => `chrome-extension://fixture/${path}`,
      getContexts: async () => [
        { tabId: 5, windowId: 3, documentUrl: 'chrome-extension://fixture/extension/popup.html' },
        { tabId: 8, windowId: 3, documentUrl: 'chrome-extension://fixture/extension/archive.html' },
      ],
      onMessage: { addListener: listener => { handler = listener; } },
      onInstalled: { addListener: () => {} },
    },
    contextMenus: { onClicked: { addListener: () => {} } },
    tabs: {
      get: async () => ({ url: 'https://www.google.com/maps/' }),
      update: async (tabId, update) => { destinations.push([tabId, update.url]); },
    },
    windows: { update: async () => {} },
    storage: {
      local: { get: async () => ({}) },
      session: { set: async ({ mapsCapture }) => {
        if (mapsCapture.found === 2) reportProgress();
        if (mapsCapture.phase !== 'running') reportFinished(mapsCapture);
      } },
    },
    scripting: { executeScript: async request => {
      const source = request.func?.toString() || '';
      if (source.includes('.finishEarly(')) {
        finishRequested = true;
        return [{ result: true }];
      }
      if (source.includes('.status(')) return [{ result: finishRequested ? { result } : {
        progress: { name: stoppedResult.name, found: 2, expected: 3, waiting: true },
      } }];
      return [{}];
    } },
  };
  await import('../extension/worker.mjs');
  const message = type => new Promise(resolve => handler({ type, tabId: 1 }, { url: 'chrome-extension://fixture/extension/popup.html' }, resolve));
  const finished = nextReceipt();
  assert.equal((await message('start-capture')).ok, true);
  await progress;
  assert.equal((await message('finish-capture')).ok, true);
  const status = await finished;
  assert.deepEqual([status.phase, status.found, status.expected, status.added, status.merged], ['partial', 2, 3, 1, 1]);
  assert.deepEqual(status.coverage, {
    total: 2, incomplete: 2, missing: { link: 1, coordinates: 2, rating: 1, reviews: 1, category: 1 },
  });
  const { places: saved, importHistory: [entry] } = JSON.parse(local.get('placesvault-v1'));
  assert.equal(saved[0].id, place.id);
  assert.equal(saved[0].note, place.note);
  assert.equal(saved[0].rating, '4.7');
  assert.equal(saved[0].reviewCount, '1003');
  assert.deepEqual([entry.title, entry.read, entry.expected, entry.added, entry.matched], [stoppedResult.name, 2, 3, 1, 1]);
  assert.deepEqual(entry.coverage, status.coverage);
  assert.equal((await message('open-history')).ok, true);
  assert.deepEqual(destinations, [[8, 'chrome-extension://fixture/extension/archive.html#aktarma-gecmisi']]);

  const fullRows = Array.from({ length: 540 }, (_, index) => ({
    name: `Place ${index + 1}`, mapsUrl: `https://www.google.com/maps?cid=${index + 1}`,
  }));
  fullRows[0].categoryCandidate = 'Yürüyüş Alanı';
  fullRows[1].sourceStatus = 'removed';
  fullRows[2].sourceStatus = 'closed_permanently';
  const excess = Array.from({ length: 4 }, (_, index) => ({ name: `Old entry ${index + 1}` }));
  result = { ...stoppedResult, expected: 540, initialExpected: 540, limited: false, rows: [...fullRows, ...excess] };
  const overflow = nextReceipt();
  assert.equal((await message('start-capture')).ok, true);
  const blocked = await overflow;
  assert.deepEqual([blocked.found, blocked.expected, blocked.added, blocked.rejected], [544, 540, 0, true]);
  assert.equal(blocked.coverage, null);
  const unchanged = JSON.parse(local.get('placesvault-v1'));
  assert.deepEqual(unchanged.places, saved);
  assert.equal(unchanged.importHistory[0].rejected, true);

  const oldPlaces = result.rows.map((row, index) => makePlace({
    name: row.name, mapsUrl: row.mapsUrl, lists: [stoppedResult.name],
    note: index === 0 ? 'Keep my trail note' : '',
    identities: [`maps-row:${result.key}|${row.name.toLowerCase()}|1`],
  }));
  local.set('placesvault-v1', JSON.stringify({ places: oldPlaces, categories: [] }));
  result = { ...result, rows: [...fullRows, fullRows[0]] };
  const complete = nextReceipt();
  assert.equal((await message('start-capture')).ok, true);
  const verified = await complete;
  assert.deepEqual([verified.phase, verified.found, verified.added, verified.merged, verified.duplicates, verified.unseen],
    ['done', 540, 0, 540, 1, 4]);
  assert.equal(verified.coverage.total, 540);
  assert.equal(verified.coverage.missing.link, 0);
  const updated = JSON.parse(local.get('placesvault-v1'));
  assert.equal(updated.places.length, 544);
  assert.equal(updated.places[0].note, 'Keep my trail note');
  assert.equal(updated.places[0].sourceCategory, 'Yürüyüş Alanı');
  assert.equal(updated.places[1].sourceStatus, 'removed');
  assert.equal(updated.places[2].sourceStatus, 'closed_permanently');
  assert.deepEqual(updated.importHistory[0].unseenIds, oldPlaces.slice(-4).map(place => place.id));
});
