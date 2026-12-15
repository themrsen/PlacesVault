import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { IDBFactory } from 'fake-indexeddb';
import { JSDOM } from 'jsdom';
import { openVault } from '../../src/storage.mjs';
import { setGlobals, until } from './environment.mjs';

const html = await readFile(new URL('../../src/page.html', import.meta.url), 'utf8');
let instance = 0;

export async function archive(t, { vault, url = 'https://placesvault.test/', chrome, persistent = true, broadcast = true, settings = {} } = {}) {
  const { window } = new JSDOM(html, { url });
  const { document } = window;
  for (const [key, value] of Object.entries(settings)) window.localStorage.setItem(key, value);
  t.after(() => window.close());
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  const downloads = [];
  const blobs = new Map();
  class ObjectURL extends URL {
    static createObjectURL(blob) { const url = `blob:https://placesvault.test/${blobs.size}`; blobs.set(url, blob); return url; }
    static revokeObjectURL(url) { blobs.delete(url); }
  }
  window.HTMLAnchorElement.prototype.click = function () { downloads.push({ file: this.download, blob: blobs.get(this.href) }); };
  let printCount = 0;
  window.print = () => { printCount += 1; };
  const messages = new window.EventTarget();
  const indexedDB = persistent ? new IDBFactory() : undefined;
  const nodeTimeout = globalThis.setTimeout;
  setGlobals(t, {
    window, document, indexedDB, location: window.location, history: window.history,
    localStorage: persistent && url.startsWith('https:') ? window.localStorage : undefined,
    Option: window.Option, chrome, URL: ObjectURL,
    ResizeObserver: class { constructor(callback) { this.callback = callback; } observe() { this.callback(); } },
    BroadcastChannel: class {
      constructor() { if (!broadcast) throw new Error('test messaging unavailable'); }
      addEventListener(name, listener) { messages.addEventListener(name, listener); }
      postMessage() {}
    },
    setTimeout: (callback, delay, ...args) => {
      const timer = nodeTimeout(callback, delay, ...args);
      if (delay === 10000) timer.unref();
      return timer;
    },
  });
  const storage = await openVault();
  t.after(() => storage.close?.());
  if (vault) await storage.update(() => vault);
  await import(`../../src/app.mjs?test=${instance += 1}`);
  const $ = id => document.getElementById(id);
  await until(() => $('missing-field-options').children.length === 5, 'Archive did not start');
  const action = (name, root = document) => {
    const button = root.querySelector(`[data-action="${name}"]`);
    assert.ok(button, `Missing ${name} button`);
    button.click();
  };
  const fire = (element, type) => element.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
  const input = (id, value, type = 'change') => { $(id).value = value; fire($(id), type); };
  const submit = id => fire($(id), 'submit');
  const upload = (files, id = 'file-input') => {
    Object.defineProperty($(id), 'files', { configurable: true, value: files });
    fire($(id), 'change');
  };
  const close = id => action('close', $(id));
  // Answers the archive's own confirmation dialog and lets the waiting action continue.
  const answer = async accept => {
    assert.equal($('confirm-dialog').open, true, 'No confirmation was asked');
    action(accept ? 'confirm-accept' : 'close', $('confirm-dialog'));
    await new Promise(resolve => nodeTimeout(resolve, 0));
  };
  const visibleRows = () => [...$('places-body').querySelectorAll('tr')];
  const announce = (data = 'archive-updated') => messages.dispatchEvent(new window.MessageEvent('message', { data }));
  const flush = async data => {
    announce(data);
    await new Promise(resolve => nodeTimeout(resolve, 25));
  };
  return { $, window, document, action, fire, input, submit, upload, close, answer, visibleRows, storage, downloads, flush, announce, indexedDB,
    get printed() { return printCount; } };
}

export const csv = (text, name = 'Places.csv') => new File([text], name);
export const notice = app => app.$('notice').textContent;
export const map = id => `https://maps.google.com/?cid=${id}`;

export async function changeStorageVersion(app, t) {
  const upgrade = app.indexedDB.open('PlacesVault', 2);
  const database = await new Promise((resolve, reject) => {
    upgrade.onsuccess = () => resolve(upgrade.result);
    upgrade.onerror = () => reject(upgrade.error);
  });
  t.after(() => database.close());
}
