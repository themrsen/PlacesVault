import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { archivePath, captureKey, checkpointKey, isMapsPage } from '../extension/context.mjs';
import { historyHash } from '../src/history.mjs';
import { makePlace } from '../src/places.mjs';
import { quickAddFields, quickAddPrefix } from '../src/quick-add.mjs';
import { setGlobals, until } from './helpers/environment.mjs';

const origin = 'chrome-extension://fixture/';
const popup = `${origin}extension/popup.html`;
const online = 'https://www.google.com/maps/';
const checkpoint = { listId: 'list-one', name: 'Weekend', records: [{ fields: { name: 'First' } }], expected: 2, stage: 'loading', documentId: 'document' };
let instance = 0;

function memory(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get: async key => key === null ? { ...data } : { [key]: data[key] },
    set: async items => { Object.assign(data, structuredClone(items)); },
    remove: async key => { for (const item of [key].flat()) delete data[item]; },
  };
}

async function worker(t, { local = {}, session = {}, options = {} } = {}) {
  const boot = {};
  const entered = [];
  const tabs = [];
  const menus = [];
  const storage = new Map();
  const reader = {
    start(id, draft) { entered.push([id, draft]); },
    status: () => ({ progress: { stage: 'loading', found: 0, expected: 2 } }),
    cancel() {}, finishEarly: () => true, pauseReading: () => true,
  };
  const chrome = {
    i18n: { getMessage: key => key },
    runtime: {
      getURL: path => `${origin}${path}`,
      getContexts: async () => [],
      onMessage: { addListener: value => { boot.message = value; } },
      onInstalled: { addListener: value => { boot.install = value; } },
    },
    tabs: {
      get: async () => ({ url: online }),
      create: async input => { tabs.push(input); },
      update: async () => {},
    },
    windows: { update: async () => {} },
    storage: { local: { ...memory(local), setAccessLevel: async () => {} }, session: memory(session) },
    contextMenus: {
      removeAll: callback => callback(),
      create: (menu, callback) => { menus.push(menu); callback(); },
      onClicked: { addListener: value => { boot.click = value; } },
    },
    scripting: { executeScript: async request => [{ result: request.func?.(...request.args) }] },
  };
  const timeout = globalThis.setTimeout;
  setGlobals(t, {
    chrome, placesVaultMaps: reader, indexedDB: undefined,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    BroadcastChannel: options.channel || class { postMessage() {} close() {} },
    setTimeout: (callback, delay, ...args) => timeout(callback, delay === 750 ? 4 : delay, ...args),
  });
  await import(`../extension/worker.mjs?test=${instance += 1}`);
  const send = (type, tabId = 1) => new Promise(resolve => {
    assert.equal(boot.message({ type, tabId }, { url: popup }, resolve), true);
  });
  const current = () => chrome.storage.session.data[captureKey];
  const when = (predicate, message) => until(() => predicate(current()), message);
  return { boot, chrome, entered, tabs, menus, reader, send, storage, current, when };
}

test('Maps page and Quick Add use valid URL, protocol, page and empty text partitions', () => {
  for (const [url, accepted] of [
    [online, true], ['https://maps.google.es/', true], ['https://google.co.uk/maps', true],
    ['https://www.google.com/search', false], ['http://www.google.com/maps/', false], ['not a URL', false],
  ]) assert.equal(isMapsPage(url), accepted, url);
  assert.equal(quickAddFields(undefined, 'https://example.test/'), null);
  assert.deepEqual(quickAddFields('  Park\n entrance  '), { name: 'Park entrance', mapsUrl: '' });
  assert.deepEqual(quickAddFields('https://www.google.com/maps/place/Caf%C3%A9+Madrid'),
    { name: 'Café Madrid', mapsUrl: 'https://www.google.com/maps/place/Caf%C3%A9+Madrid' });
  assert.equal(quickAddFields('', 'https://www.google.com/maps/place/%C0').name, '');
  assert.equal(quickAddFields('x'.repeat(251)).name.length, 250);
  assert.equal(quickAddFields('', 'https://www.google.com/maps?cid=1').name, '');
});

test('worker routes only popup messages, installs context menus, and cleans up Quick Add drafts', async t => {
  const fresh = { expires: Date.now() + 60000 };
  const expiredKey = `${quickAddPrefix}expired`;
  const brokenKey = `${quickAddPrefix}broken`;
  const freshKey = `${quickAddPrefix}fresh`;
  const { boot, chrome, tabs, menus, send } = await worker(t, { session: {
    [expiredKey]: { expires: Date.now() - 1 }, [brokenKey]: null, [freshKey]: fresh,
  } });
  assert.equal(boot.message({ type: 'start-capture' }, { url: online }, () => {}), false);
  assert.equal(boot.message({ type: 'unknown' }, { url: popup }, () => {}), false);
  chrome.runtime.lastError = { message: 'Menus are unavailable' };
  boot.install();
  assert.equal(menus.length, 0);
  delete chrome.runtime.lastError;
  boot.install();
  assert.deepEqual(menus.map(menu => menu.title), ['fromSelection', 'fromLink']);
  assert.deepEqual(menus.map(menu => menu.id), ['placesvault-add-selection', 'placesvault-add-link']);
  boot.click({ menuItemId: 'unrelated' });
  boot.click({ menuItemId: 'placesvault-add-selection', selectionText: '  ' });
  assert.deepEqual(tabs, []);
  boot.click({ menuItemId: 'placesvault-add-selection', selectionText: ' Park ' });
  await until(() => tabs.length === 1, 'Quick Add did not open an archive tab');
  assert.match(tabs[0].url, /archive\.html#yer-ekle=[\da-f-]{36}$/);
  const drafts = chrome.storage.session.data;
  assert.equal(drafts[expiredKey], undefined);
  assert.equal(drafts[brokenKey], undefined);
  assert.deepEqual(drafts[freshKey], fresh);
  assert.ok(Object.values(drafts).some(draft => draft?.name === 'Park'));
  let failed = false;
  chrome.tabs.create = async () => { failed = true; throw new Error('test tab closed'); };
  boot.click({ menuItemId: 'placesvault-add-link', linkUrl: `${online}place/Test` });
  await until(() => failed && !Object.values(drafts).some(draft => draft?.name === 'Test'), 'A failed tab left a draft behind');
  chrome.tabs.create = async input => { tabs.push(input); };
  assert.equal((await send('open-archive')).ok, true);
  chrome.runtime.getContexts = async () => [{ tabId: 7, windowId: 2, documentUrl: `${origin}${archivePath}` }];
  chrome.tabs.update = async () => { throw new Error('test tab moved'); };
  assert.equal((await send('open-history')).ok, true);
  assert.match(tabs.at(-1).url, /#aktarma-gecmisi$/);
});

test('worker transition rules handle interrupted runs, discard, blocked actions and cancellation', async t => {
  const { chrome, reader, send, when, current } = await worker(t, { local: { [checkpointKey]: checkpoint }, session: {
    [captureKey]: { phase: 'partial', canResume: true },
  } });
  assert.equal((await send('capture-status')).status.phase, 'partial');
  assert.equal((await send('start-capture')).ok, false);
  assert.equal((await send('discard-checkpoint')).ok, true);
  assert.equal(current().phase, 'cancelled');
  assert.equal((await send('resume-capture')).ok, false);
  assert.equal((await send('start-capture', 'x')).ok, false);
  assert.equal((await send('cancel-capture')).ok, true);
  assert.equal((await send('finish-capture')).ok, true);
  assert.equal((await send('pause-capture')).ok, true);
  chrome.storage.session.data[captureKey] = { phase: 'running' };
  assert.equal((await send('capture-status')).status.phase, 'error');
  chrome.storage.session.data[captureKey] = { phase: 'paused', canResume: true };
  assert.equal((await send('capture-status')).status.canResume, false);
  assert.equal((await send('start-capture')).ok, true);
  assert.equal((await send('start-capture')).ok, false);
  assert.equal((await send('pause-capture')).ok, false);
  assert.equal((await send('finish-capture')).ok, false);
  assert.equal((await send('discard-checkpoint')).ok, false);
  reader.status = () => ({ progress: { found: 1, canPause: true, stage: 'loading', expected: 2 } });
  await when(status => status?.canPause, 'Capture did not become pausable');
  reader.pauseReading = () => false;
  reader.finishEarly = () => false;
  assert.equal((await send('pause-capture')).ok, false);
  assert.equal((await send('finish-capture')).ok, false);
  reader.cancel = () => { throw new Error('Tab closed during cancel'); };
  assert.equal((await send('cancel-capture')).ok, true);
  await when(status => status?.phase === 'cancelled', 'Cancellation did not terminate the job');
});

test('worker saves a receipt when the archive changed but cross-tab notifications are unavailable', async t => {
  const { chrome, reader, send, when, storage } = await worker(t, { options: {
    channel: class { postMessage() { throw new Error('Messaging unavailable'); } close() {} },
  } });
  chrome.tabs.get = async () => ({ url: 'https://example.test/' });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'error', 'Non-Maps capture should fail');
  chrome.tabs.get = async () => ({ url: online });
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', expected: 2, rows: [
    { name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1', categoryLabelSource: 'details', sourceCategory: 'Park' },
  ], limited: true, detailInterrupted: true, checkpoint } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'partial', 'A saved capture lost its receipt');
  const saved = JSON.parse(storage.get('placesvault-v1'));
  assert.equal(saved.places[0].name, 'Park');
  const receipt = (await send('capture-status')).status;
  assert.equal(receipt.added, 1);
  assert.equal(receipt.typesFromCards, 1);
  assert.equal(receipt.canResume, true);
  assert.match(receipt.message, /Ayrıntıları okuma yarıda bırakıldı/);
  assert.equal(receipt.attention, false, 'A pass the person stopped is not a warning');
});

test('worker explains a detail pass that stopped after repeated failures', async t => {
  const { reader, send, when } = await worker(t);
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', expected: 1, rows: [{ name: 'Park' }],
    limited: false, detailInterrupted: true, detailStop: 'failed' } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done' && /üst üste/.test(status.message), 'A failed detail pass was not explained');
  assert.equal((await send('capture-status')).status.attention, true);
});

test('worker points a list without an ID, read one place at a time, to Takeout', async t => {
  const { reader, send, when } = await worker(t);
  reader.status = () => ({ result: { name: 'Yıldızlı yerler', key: 'Yıldızlı yerler', listId: '', expected: 1, limited: false,
    detailsRead: 1, rows: [{ name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1' }] } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done', 'The list without an ID was not saved');
  const { message, attention } = (await send('capture-status')).status;
  assert.match(message, /tek tek açılarak okundu\. Yıldızlı yerleri Google Takeout’taki Maps \(your places\) dosyasıyla/);
  assert.equal(attention, false);
});

test('worker records an emptied list and flags the rows it no longer shows', async t => {
  const { reader, send, when, storage } = await worker(t);
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', listId: 'one', expected: 1, limited: false, rows: [
    { name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1' },
  ] } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done' && status.found === 1, 'The first reading was not saved');
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', listId: 'one', expected: 0, initialExpected: 0, rows: [], limited: false, detailsRead: 0 } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done' && status.found === 0, 'The empty reading was not saved');
  const receipt = (await send('capture-status')).status;
  assert.equal(receipt.unseen, 1);
  assert.equal(receipt.added, 0);
  const saved = JSON.parse(storage.get('placesvault-v1'));
  assert.equal(saved.places.length, 1);
  assert.deepEqual(saved.importHistory.find(entry => entry.read === 0).unseenIds, [saved.places[0].id]);
});

test('worker leaves out places the person deleted and says how to bring them back', async t => {
  const { reader, send, when, storage } = await worker(t);
  const rows = [{ name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1' }, { name: 'Pier', mapsUrl: 'https://maps.google.com/?cid=2' }];
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', listId: 'one', expected: 2, limited: false, rows } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done' && status.added === 2, 'The first reading was not saved');
  const first = JSON.parse(storage.get('placesvault-v1'));
  const park = first.places.find(place => place.name === 'Park');
  storage.set('placesvault-v1', JSON.stringify({ ...first, places: first.places.filter(place => place !== park && place.id !== park.id),
    deleted: [{ ...park, deletedAt: 1000 }] }));
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done' && status.forgotten === 1, 'A deleted place was not left out');
  const receipt = (await send('capture-status')).status;
  assert.equal(receipt.added, 0);
  assert.match(receipt.message, /Daha önce sildiğin yerler eklenmedi/);
  const saved = JSON.parse(storage.get('placesvault-v1'));
  assert.deepEqual(saved.places.map(place => place.name), ['Pier']);
  assert.deepEqual(saved.importHistory[0].forgottenIds, [park.id]);
});

test('worker does not save anything when tab access or the reader handshake fails', async t => {
  const { chrome, reader, send, when, storage } = await worker(t);
  const original = chrome.scripting.executeScript;
  chrome.scripting.executeScript = async request => {
    if (request.files) throw new Error('test injection denied');
    return original(request);
  };
  assert.equal((await send('start-capture')).ok, true);
  await when(status => /Açık Google Haritalar sekmesine erişilemedi/.test(status?.message), 'Injection error went missing');
  chrome.scripting.executeScript = original;
  reader.status = () => ({ malformed: true });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => /Aktarma kesildi/.test(status?.message), 'Handshake error went missing');
  reader.status = () => ({ result: { expected: 2 } });
  assert.equal((await send('start-capture')).ok, true);
  await when(status => /Liste okunamadı/.test(status?.message), 'Malformed reader result was accepted');
  assert.equal(storage.has('placesvault-v1'), false);
});

test('worker cancellation wins while both tab lookup and script injection are still pending', async t => {
  const { chrome, reader, send, when, entered } = await worker(t);
  let gate = Promise.withResolvers();
  const get = chrome.tabs.get;
  chrome.tabs.get = () => gate.promise;
  assert.equal((await send('start-capture')).ok, true);
  assert.equal((await send('cancel-capture')).ok, true);
  gate.resolve({ url: online });
  await when(status => status?.phase === 'cancelled', 'Cancellation during tab lookup was ignored');
  chrome.tabs.get = get;
  gate = Promise.withResolvers();
  let injected = false;
  const execute = chrome.scripting.executeScript;
  chrome.scripting.executeScript = async request => {
    if (request.files) { injected = true; return gate.promise; }
    return execute(request);
  };
  reader.status = () => assert.fail('The reader must not start after cancellation');
  assert.equal((await send('start-capture')).ok, true);
  await until(() => injected, 'The fixture never reached injection');
  assert.equal((await send('cancel-capture')).ok, true);
  gate.resolve([{}]);
  await when(status => status?.phase === 'cancelled', 'Cancellation during injection was ignored');
  assert.equal(entered.length, 0);
});

test('worker reuses an open archive tab and changes its address only when the view must change', async t => {
  const { chrome, send } = await worker(t);
  const updates = [];
  const focused = [];
  chrome.tabs.update = async (tabId, update) => { updates.push([tabId, update]); };
  chrome.windows.update = async windowId => { focused.push(windowId); throw new Error('test window closed'); };
  chrome.runtime.getContexts = async () => [{ tabId: 7, windowId: 2, documentUrl: `${origin}${archivePath}${historyHash}` }];
  assert.equal((await send('open-archive')).ok, true);
  chrome.runtime.getContexts = async () => [{ tabId: 7, windowId: -1, documentUrl: `${origin}${archivePath}` }];
  assert.equal((await send('open-archive')).ok, true);
  assert.deepEqual(updates, [[7, { active: true, url: `${origin}${archivePath}` }], [7, { active: true }]]);
  assert.deepEqual(focused, [2]);
});

test('worker status covers an empty session, a stored receipt, draft messages and a job that starts mid-read', async t => {
  const { chrome, reader, send, when } = await worker(t);
  assert.equal((await send('capture-status')).status, undefined);
  chrome.storage.session.data[captureKey] = { phase: 'done', found: 2 };
  assert.deepEqual((await send('capture-status')).status, { phase: 'done', found: 2 });
  chrome.storage.local.data[checkpointKey] = checkpoint;
  delete chrome.storage.session.data[captureKey];
  assert.match((await send('capture-status')).status.message, /Taslak bu cihazda saklanıyor/);
  chrome.storage.session.data[captureKey] = { phase: 'paused', message: 'Earlier pause note' };
  assert.equal((await send('capture-status')).status.message, 'Earlier pause note');
  delete chrome.storage.local.data[checkpointKey];
  const gate = Promise.withResolvers();
  const get = chrome.storage.session.get;
  chrome.storage.session.get = async key => { await gate.promise; return get(key); };
  const status = send('capture-status');
  assert.equal((await send('start-capture')).ok, true);
  gate.resolve();
  assert.equal((await status).status.phase, 'running');
  reader.status = () => ({ result: { error: 'unknown-reader-error' } });
  await when(value => value?.phase === 'error', 'An unknown reader error did not finish the job');
  assert.match((await send('capture-status')).status.message, /Liste okunamadı/);
});

test('worker keeps only valid, growing drafts and refuses to cancel while a pause is being saved', async t => {
  const { chrome, reader, send, when } = await worker(t);
  let snapshot = { progress: { stage: 'loading', found: 1, expected: 2 }, checkpoint: { listId: '', records: [{}] } };
  let reads = 0;
  reader.status = () => { reads += 1; return snapshot; };
  assert.equal((await send('start-capture')).ok, true);
  await until(() => reads > 1, 'The reader was not polled');
  snapshot = { ...snapshot, checkpoint: { ...checkpoint, records: [{}, {}, {}] } };
  const afterOversized = reads;
  await until(() => reads > afterOversized + 1, 'The oversized draft was not offered');
  assert.equal(chrome.storage.local.data[checkpointKey], undefined);
  snapshot = { result: { paused: { listId: '', records: [] } } };
  await when(value => value?.phase === 'error', 'An unusable pause was accepted');
  assert.match((await send('capture-status')).status.message, /Taslak kaydedilemedi/);

  const longer = { ...checkpoint, records: [{ fields: { name: 'First' } }, { fields: { name: 'Second' } }] };
  snapshot = { progress: { stage: 'loading', found: 2, expected: 2, canPause: true }, checkpoint: longer };
  assert.equal((await send('start-capture')).ok, true);
  await until(() => chrome.storage.local.data[checkpointKey]?.records.length === 2, 'The longer draft was not stored');
  snapshot = { ...snapshot, checkpoint };
  const afterShorter = reads;
  await until(() => reads > afterShorter + 1, 'The shorter draft was not offered');
  assert.equal(chrome.storage.local.data[checkpointKey].records.length, 2);
  await when(value => value?.canPause, 'Capture did not become pausable');
  assert.equal((await send('pause-capture')).ok, true);
  const refused = await send('cancel-capture');
  assert.equal(refused.ok, false);
  assert.match(refused.message, /kaydediliyor/);
  snapshot = { result: { paused: checkpoint } };
  await when(value => value?.phase === 'paused', 'The pause did not finish');
  assert.equal((await send('capture-status')).status.found, 2);
});

test('worker receipts cover an empty capture, an unknown total, ambiguous rows and an unavailable archive', async t => {
  const { reader, send, when, storage } = await worker(t);
  const cid = id => `https://maps.google.com/?cid=${id}`;
  storage.set('placesvault-v1', JSON.stringify({ categories: [], places: [
    makePlace({ name: 'Cafe', lists: ['Weekend'], mapsUrl: cid(1) }),
    makePlace({ name: 'Cafe', lists: ['Weekend'], mapsUrl: cid(2) }),
  ] }));
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', listId: 'one', rows: [] } });
  assert.equal((await send('start-capture')).ok, true);
  await when(value => value?.phase === 'error', 'An empty capture was saved');
  assert.match((await send('capture-status')).status.message, /okunabilen yer bulunamadı/);
  reader.status = () => ({ result: { name: 'Weekend', key: 'one', listId: 'one', rows: [{ name: 'Cafe' }] } });
  assert.equal((await send('start-capture')).ok, true);
  await when(value => value?.phase === 'partial', 'The ambiguous capture did not finish');
  const receipt = (await send('capture-status')).status;
  assert.equal(receipt.expected, null);
  assert.equal(receipt.pending, 1);
  assert.match(receipt.message, /Kimliği belirsiz yerler kaydedilmedi/);
  globalThis.localStorage.setItem = () => { throw new Error('test storage disabled'); };
  assert.equal((await send('start-capture')).ok, true);
  await when(value => /Yerel arşiv açılamadı/.test(value?.message), 'A capture was accepted without a persistent archive');
});

test('worker closes an IndexedDB archive and reports a draft it could not remove after a complete resume', async t => {
  const { chrome, reader, send, when } = await worker(t, { local: { [checkpointKey]: checkpoint } });
  globalThis.indexedDB = new IDBFactory();
  chrome.storage.local.remove = async () => { throw new Error('test storage busy'); };
  reader.status = () => ({ result: { name: 'Weekend', key: 'list-one', listId: 'list-one', expected: 1,
    rows: [{ name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1' }] } });
  assert.equal((await send('resume-capture')).ok, true);
  await when(value => value?.phase === 'done', 'The resumed capture did not finish');
  const receipt = (await send('capture-status')).status;
  assert.match(receipt.message, /Eski taslak kapatılamadı/);
  assert.equal(receipt.added, 1);
});

test('a finished receipt can be put away, one older than half an hour is forgotten, and a running one stays', async t => {
  const { chrome, reader, send, when } = await worker(t);
  chrome.storage.session.data[captureKey] = { phase: 'done', found: 2, settledAt: Date.now() };
  assert.equal((await send('capture-status')).status.phase, 'done');
  assert.equal((await send('clear-status')).ok, true);
  assert.equal((await send('capture-status')).status, undefined);
  chrome.storage.session.data[captureKey] = { phase: 'partial', found: 2, settledAt: Date.now() - 31 * 60 * 1000 };
  assert.equal((await send('capture-status')).status, undefined);
  assert.equal(captureKey in chrome.storage.session.data, false, 'A stale receipt is removed, not only hidden');
  assert.equal((await send('start-capture')).ok, true);
  const refused = await send('clear-status');
  assert.deepEqual([refused.ok, refused.message], [false, 'Aktarma sürerken sonuç kapatılamaz.']);
  reader.status = () => ({ result: { error: 'unknown-reader-error' } });
  await when(value => value?.phase === 'error', 'The job did not finish');
  assert.equal(typeof chrome.storage.session.data[captureKey].settledAt, 'number', 'A settled result records when it settled');
});

test('reading a list again says what changed since the last time: nothing, or places now closed', async t => {
  const { reader, send, when } = await worker(t);
  const row = sourceStatus => ({ name: 'Park', mapsUrl: 'https://maps.google.com/?cid=1', ...(sourceStatus ? { sourceStatus } : {}) });
  const read = (rows, id = 'one') => () => ({ result: { name: 'Weekend', key: id, listId: id, expected: rows.length, limited: false, rows } });
  reader.status = read([row()]);
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done', 'The first reading was not saved');
  let receipt = (await send('capture-status')).status;
  assert.deepEqual([receipt.repeat, receipt.closed], [false, 0]);
  assert.doesNotMatch(receipt.message, /değişiklik yok/, 'A first reading has nothing to compare with');
  await send('clear-status');
  reader.status = read([row()]);
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done', 'The second reading was not saved');
  receipt = (await send('capture-status')).status;
  assert.equal(receipt.repeat, true);
  assert.match(receipt.message, /^Son aktarmadan beri listede değişiklik yok\./);
  await send('clear-status');
  reader.status = read([row('closed_permanently')]);
  assert.equal((await send('start-capture')).ok, true);
  await when(status => status?.phase === 'done', 'The third reading was not saved');
  receipt = (await send('capture-status')).status;
  assert.equal(receipt.closed, 1);
  assert.doesNotMatch(receipt.message, /değişiklik yok/);
  assert.match(receipt.message, /Haritalar’da kapanan yerleri Arşiv sağlığı listeler\./);
});

test('batch commits each list separately including empty lists and merges shared places only once', async t => {
  const { reader, send, storage, entered, when, current } = await worker(t);
  const names = ['Tea', 'Empty', 'Walks'];
  let name;
  reader.savedLists = (_, title) => title ? Boolean(name = title) : names;
  reader.status = () => ({ result: { name, key: name, listId: name, expected: name === 'Empty' ? 0 : 1,
    rows: name === 'Empty' ? [] : [{ name: 'Cafe', mapsUrl: 'https://maps.google.com/?cid=1' }] } });
  assert.equal((await send('start-capture-all')).ok, true);
  await when(s => s?.phase === 'done', 'batch incomplete');
  assert.deepEqual(current().batch, { completed: 3, total: 3, added: 1 });
  assert.equal(new Set(entered.map(([id]) => id)).size, 3);
  const saved = JSON.parse(storage.get('placesvault-v1'));
  assert.equal(saved.importHistory.length, 3);
  assert.deepEqual(saved.places[0].lists.sort(), ['Tea', 'Walks']);
});

test('a batch stops before reading an unexpected or inaccessible list and retains earlier saves', async t => {
  const { reader, when, send, current, storage } = await worker(t);
  reader.savedLists = () => { throw Error(); };
  await send('start-capture-all');
  await when(s => s.phase === 'error', 'missing panel');
  assert.match(current().message, /Listeler okunamadı/);
  reader.savedLists = (_, title) => title ? false : ['Tea'];
  await send('start-capture-all');
  await when(s => s.phase === 'error', 'inaccessible row');
  reader.savedLists = (_, title) => title ? true : ['Tea', 'Other'];
  reader.status = () => ({ result: { name: 'Tea', expected: 0, rows: [] } });
  await send('start-capture-all');
  await when(s => s.phase === 'error', 'wrong title');
  assert.equal(current().batch.completed, 1);
  assert.equal(JSON.parse(storage.get('placesvault-v1')).importHistory.length, 1);
  reader.status = () => ({ result: { name: 'Tea', expected: 2, rows: [{ name: 'Cafe' }] } });
  await send('start-capture-all');
  await when(s => s.phase === 'partial', 'partial import');
  assert.equal(current().batch.completed, 0);
  reader.status = () => ({ result: { paused: checkpoint } });
  await send('start-capture-all');
  await when(s => s.phase === 'paused', 'paused batch');
  assert.equal((await send('start-capture-all')).ok, false);
});

test('cancellation while discovering or opening a list never starts the reader', async t => {
  const { reader, send, when, entered, chrome } = await worker(t);
  const run = chrome.scripting.executeScript;
  for (const stage of ['panel', 'before', 'after']) {
    chrome.scripting.executeScript = async request => {
      if (request.func?.toString().includes('savedLists')) {
        const opening = Boolean(request.args[1]);
        if (opening === (stage === 'after')) await send('cancel-capture');
        return [{ result: stage === 'panel' ? null : ['Tea'] }];
      }
      return run(request);
    };
    await send('start-capture-all');
    await when(s => s.phase === 'cancelled', 'cancel navigation');
  }
  assert.equal(entered.length, 0);
});

test('only the Maps top frame controls its own green readiness badge', async t => {
  const { chrome, boot } = await worker(t);
  const badges = [];
  chrome.action = {
    setBadgeBackgroundColor: async data => badges.push(data),
    setBadgeText: async data => badges.push(data),
  };
  const sender = { url: online, frameId: 0, tab: { id: 8 } };
  for (const state of ['lists', 'list', 'none']) {
    await new Promise(resolve => assert.equal(boot.message({ type: 'maps-panel', state, tabId: 2 }, sender, resolve), true));
  }
  assert.deepEqual(badges.map(entry => entry.tabId), [8, 8, 8, 8, 8]);
  assert.deepEqual(badges.map(entry => entry.text ?? entry.color), ['#146C43', '✓', '#146C43', '✓', '']);
  for (const change of [{ frameId: 2 }, { tab: null }, { url: 'https://example.com' }]) {
    assert.equal(boot.message({ type: 'maps-panel' }, { ...sender, ...change }, () => {}), false);
  }
});

test('seven lists continue after an unstable third list without saving or counting it', async t => {
  const { reader, send, storage, when, current } = await worker(t);
  const names = ['One', 'Two', 'Favoriler', 'Four', 'Five', 'Six', 'Seven'];
  let title;
  reader.start = (_, draft, name) => { title = name; };
  reader.savedLists = (_, name) => name ? true : names;
  reader.status = () => ({ result: title === 'Favoriler' ? { error: 'unstable-list' } :
    { name: title, listId: title, expected: 0, rows: [] } });
  await send('start-capture-all');
  await when(s => s?.phase === 'done', 'did not reach final list');
  assert.equal(current().name, 'Seven');
  assert.deepEqual(current().batch, { completed: 6, total: 7, added: 0, skipped: ['Favoriler'] });
  assert.equal(JSON.parse(storage.get('placesvault-v1')).importHistory.length, 6);
  names.splice(3);
  await send('start-capture-all');
  await when(s => s?.phase === 'error', 'unstable last list');
  assert.deepEqual(current().batch.skipped, ['Favoriler']);
});
