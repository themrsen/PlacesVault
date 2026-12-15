import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { emptyVault, makePlace } from '../src/places.mjs';
import { openVault } from '../src/storage.mjs';
import { setGlobals } from './helpers/environment.mjs';

const addPlace = name => vault => ({ places: [...vault.places, makePlace({ name })] });
const names = vault => vault.places.map(place => place.name);

test('IndexedDB serializes concurrent additions, rolls back a failed write, and reopens the archive', async t => {
  const indexedDB = new IDBFactory();
  setGlobals(t, { indexedDB });
  const first = await openVault();
  const second = await openVault();
  t.after(() => { first.close(); second.close(); });
  assert.equal(first.persistent, true);
  assert.deepEqual(first.vault, emptyVault());
  await Promise.all([first.update(addPlace('Park')), second.update(addPlace('Cafe'))]);
  const failure = new Error('test write cancelled');
  await assert.rejects(second.update(() => { throw failure; }), failure);
  assert.deepEqual(names(await first.read()), ['Park', 'Cafe']);
  const upgraded = indexedDB.open('PlacesVault', 2);
  await new Promise((resolve, reject) => {
    upgraded.onsuccess = () => { upgraded.result.close(); resolve(); };
    upgraded.onerror = () => reject(upgraded.error);
    upgraded.onblocked = () => reject(new Error('Outdated connections should close on versionchange'));
  });
});

test('local storage fallback preserves existing data and uses a lock when available', async t => {
  const data = new Map([['placesvault-v1', JSON.stringify({ places: [makePlace({ name: 'Museum' })], categories: [] })]]);
  const events = [];
  const localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
  const indexedDB = { open() {
    const request = {};
    queueMicrotask(() => { request.error = new Error('IndexedDB disabled'); request.onerror(); });
    return request;
  } };
  const navigator = { locks: { request: async (name, action) => { events.push(name); return action(); } } };
  setGlobals(t, { indexedDB, localStorage, navigator });
  const storage = await openVault();
  assert.equal(storage.persistent, true);
  assert.deepEqual(names(storage.vault), ['Museum']);
  assert.equal(data.has('placesvault-v1-write-test'), false);
  assert.deepEqual(names(await storage.update(addPlace('Park'))), ['Museum', 'Park']);
  assert.deepEqual(events, ['placesvault-v1']);
  delete navigator.locks;
  await storage.update(addPlace('Library'));
  assert.deepEqual(names(await (await openVault()).read()), ['Museum', 'Park', 'Library']);
});

test('if both stores are blocked, writes work in memory and a late connection is closed', async t => {
  let closed = false;
  const request = { result: { close: () => { closed = true; } } };
  const indexedDB = { open() { queueMicrotask(() => request.onblocked()); return request; } };
  const localStorage = { getItem: () => 'invalid stored JSON' };
  setGlobals(t, { indexedDB, localStorage });
  const storage = await openVault();
  request.onsuccess();
  assert.equal(closed, true);
  assert.equal(storage.persistent, false);
  await storage.update(addPlace('Park'));
  assert.deepEqual(names(await storage.read()), ['Park']);
  assert.deepEqual(names(await (await openVault()).read()), []);
});

test('a write the browser aborts reports the browser error or a generic failure', async t => {
  const abortErrors = [new Error('test quota exceeded'), null];
  const database = {
    close() {},
    transaction(name, mode) {
      const transaction = { error: null };
      transaction.objectStore = () => ({
        get() {
          const read = {};
          queueMicrotask(() => {
            read.onsuccess();
            if (mode === 'readonly') return transaction.oncomplete();
            transaction.error = abortErrors.shift();
            transaction.onabort();
          });
          return read;
        },
        put() {},
      });
      return transaction;
    },
  };
  const indexedDB = { open() {
    const request = { result: database };
    queueMicrotask(() => request.onsuccess());
    return request;
  } };
  setGlobals(t, { indexedDB });
  const storage = await openVault();
  assert.equal(storage.persistent, true);
  await assert.rejects(storage.update(addPlace('Park')), /test quota exceeded/);
  await assert.rejects(storage.update(addPlace('Park')), /Kayıt tamamlanamadı/);
});
