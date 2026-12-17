import assert from 'node:assert/strict';
import { test } from 'node:test';
import { captureKey, checkpointKey } from '../extension/context.mjs';
import { quickAddHash, quickAddPrefix } from '../src/quick-add.mjs';

test('pause survives worker restart, a different list preserves the draft, and a complete resume consumes it', async () => {
  const vaultValues = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: key => vaultValues.get(key), setItem: (key, value) => vaultValues.set(key, value), removeItem: key => vaultValues.delete(key) },
  });
  let handler;
  let onInstall;
  let onMenuClick;
  let mode = 'collect';
  let startDraft;
  let expectStatus = () => {};
  const savedDrafts = new Map();
  const sessionValues = new Map();
  const createdTabs = [];
  const menus = [];
  const rows = Array.from({ length: 540 }, (_, index) => ({ name: `Place ${index + 1}` }));
  const checkpoint = {
    listId: 'trip-list', name: 'Trip', documentId: 'fixture-document', expected: 540, top: 1000, head: ['a'], anchors: ['b'],
    records: rows.slice(0, 511).map(fields => ({ fields, keys: [], slots: [] })),
  };
  const flags = { name: checkpoint.name, found: 511, expected: 540, canPause: true, waiting: true };
  const complete = { key: checkpoint.listId, listId: checkpoint.listId, name: checkpoint.name, expected: 540, rows };
  const waitForStatus = criterion => new Promise(resolve => {
    expectStatus = status => { if (criterion(status)) resolve(status); };
  });
  const area = (values, record) => ({
    get: async key => key === null ? Object.fromEntries(values) : { [key]: structuredClone(values.get(key)) },
    set: async items => {
      for (const [key, value] of Object.entries(items)) {
        values.set(key, structuredClone(value));
        if (key === captureKey) record(value);
      }
    },
    remove: async keys => { for (const key of [keys].flat()) values.delete(key); },
  });
  globalThis.chrome = {
    i18n: { getMessage: key => key },
    runtime: {
      getURL: path => `chrome-extension://fixture/${path}`,
      onInstalled: { addListener: listener => { onInstall = listener; } },
      onMessage: { addListener: listener => { handler = listener; } },
    },
    contextMenus: {
      removeAll: callback => callback(),
      create: options => menus.push(options),
      onClicked: { addListener: listener => { onMenuClick = listener; } },
    },
    tabs: {
      get: async () => ({ url: 'https://www.google.com/maps/' }),
      create: async options => { createdTabs.push(options); },
    },
    storage: { local: area(savedDrafts), session: area(sessionValues, status => expectStatus(status)) },
    scripting: { executeScript: async request => {
      const source = request.func?.toString() || '';
      if (source.includes('.pauseReading(')) {
        mode = 'pause';
        return [{ result: true }];
      }
      if (source.includes('.start(')) startDraft = request.args[1];
      if (source.includes('.status(')) {
        if (mode === 'pause') return [{ result: { result: { paused: checkpoint } } }];
        if (mode === 'wrong-list') return [{ result: { result: { error: 'resume-other-list' } } }];
        if (mode === 'partial') return [{ result: { result: { ...complete, rows: rows.slice(0, 511), limited: true, checkpoint } } }];
        if (mode === 'done') return [{ result: { result: complete } }];
        return [{ result: { progress: flags, checkpoint: request.args[1] ? checkpoint : null } }];
      }
      return [{}];
    } },
  };
  await import('../extension/worker.mjs');
  const message = type => new Promise(resolve => handler({ type, tabId: 1 }, { url: 'chrome-extension://fixture/extension/popup.html' }, resolve));
  const ready = waitForStatus(status => status.canPause);
  assert.equal((await message('start-capture')).ok, true);
  await ready;
  assert.equal(savedDrafts.get(checkpointKey).records.length, 511);
  const paused = waitForStatus(status => status.phase === 'paused');
  assert.equal((await message('pause-capture')).ok, true);
  assert.equal((await paused).found, 511);
  assert.equal(vaultValues.has('placesvault-v1'), false);

  sessionValues.clear();
  await import('../extension/worker.mjs?worker-restart');
  assert.equal((await message('capture-status')).status.phase, 'paused');
  assert.equal((await message('start-capture')).ok, false);
  mode = 'wrong-list';
  const wrongList = waitForStatus(status => status.phase === 'paused');
  assert.equal((await message('resume-capture')).ok, true);
  assert.match((await wrongList).message, /ait olduğu/);
  assert.equal(savedDrafts.get(checkpointKey).records.length, 511);

  mode = 'done';
  const done = waitForStatus(status => status.phase === 'done');
  assert.equal((await message('resume-capture')).ok, true);
  assert.equal((await done).added, 540);
  assert.equal(startDraft.listId, checkpoint.listId);
  assert.equal(savedDrafts.has(checkpointKey), false);
  const archive = JSON.parse(vaultValues.get('placesvault-v1'));
  assert.equal(archive.places.length, 540);
  assert.equal(archive.importHistory.length, 1);

  vaultValues.delete('placesvault-v1');
  mode = 'partial';
  const partial = waitForStatus(status => status.phase === 'partial');
  assert.equal((await message('start-capture')).ok, true);
  assert.equal((await partial).added, 511);
  assert.equal((await message('capture-status')).status.canResume, true);
  mode = 'done';
  const retry = waitForStatus(status => status.phase === 'done');
  assert.equal((await message('resume-capture')).ok, true);
  const finalStatus = await retry;
  assert.deepEqual([finalStatus.found, finalStatus.added, finalStatus.merged], [540, 29, 511]);
  const resumedArchive = JSON.parse(vaultValues.get('placesvault-v1'));
  assert.equal(resumedArchive.places.length, 540);
  assert.equal(resumedArchive.importHistory[0].previousRead, 511);

  onInstall();
  assert.deepEqual(menus.map(item => item.contexts), [['selection'], ['link']]);
  onMenuClick({ menuItemId: 'placesvault-add-selection', selectionText: 'Private selected place name' });
  onMenuClick({ menuItemId: 'placesvault-add-link', linkUrl: 'https://www.google.com/maps/place/Caf%C3%A9+Central/' });
  for (let attempt = 0; attempt < 10 && createdTabs.length < 2; attempt += 1) {
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(createdTabs.length, 2);
  for (const tab of createdTabs) assert.match(tab.url, new RegExp(`^chrome-extension://fixture/extension/archive.html${quickAddHash}[a-f0-9-]+`));
  const fields = [...sessionValues].filter(([key]) => key.startsWith(quickAddPrefix)).map(([, value]) => value);
  assert.deepEqual(fields.map(draft => [draft.name, draft.mapsUrl]), [
    ['Private selected place name', ''], ['Café Central', 'https://www.google.com/maps/place/Caf%C3%A9+Central/'],
  ]);
});
