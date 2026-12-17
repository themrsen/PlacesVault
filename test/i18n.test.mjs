import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { preferredLanguage, translate, mountLanguage, followLanguage } from '../src/i18n.mjs';
import { english } from '../src/english.mjs';
import { countryLabel } from '../src/location.mjs';
import { normalizeVaultLabels } from '../src/categorize.mjs';

test('language preferences are checked before using the browser default', () => {
  const saved = value => () => ({ getItem: () => value });
  assert.equal(preferredLanguage('en-US', saved('tr')), 'tr');
  assert.equal(preferredLanguage('tr-TR', saved('en-US')), 'en-US');
  assert.equal(preferredLanguage('tr-TR', saved('invalid')), 'tr');
  assert.equal(preferredLanguage('es-ES', () => { throw Error(); }), 'en-US');
  assert.equal(countryLabel('İspanya', 'en-US'), 'Spain');
  assert.equal(countryLabel('Madrid', 'en-US'), 'Madrid');
  assert.equal(countryLabel('İspanya', 'tr'), 'İspanya');
  const vault = { categories: ['Restaurants', 'Restoranlar'], places: [{ category: 'Restaurants', sourceCategory: '' }] };
  assert.equal(normalizeVaultLabels(vault, true), vault);
});

test('catalog preserves values and formats English nouns without rewriting user text', async () => {
  const en = translate.bind(null, 'en-US');
  assert.equal(en`${1} yer`, '1 place');
  assert.equal(en`${12} yer`, '12 places');
  assert.equal(en`${'Kapat {1} <img>'} için kategori seç`, 'Choose a category for Kapat {1} <img>');
  assert.equal(en('constructor'), 'constructor');
  assert.equal(en('Tüm yerler'), 'All places');
  for (const [source, translated] of Object.entries(english)) {
    assert.ok(translated.trim(), source);
    const indices = text => [...new Set([...text.matchAll(/\{(\d+)[}:]/g)].map(match => match[1]))].sort();
    assert.deepEqual(indices(translated), indices(source), source);
  }
  for (const file of ['src/page.html', 'extension/popup.html']) {
    const html = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    for (const [, label] of html.matchAll(/(?:>|(?:aria-label|label|placeholder|title)=")([^<>"]*[İıŞşÖöĞğÇçÜü][^<>"]*)(?=<|")/gu)) {
      if (label.trim() !== 'Türkçe') assert.ok(english[label.trim()], label);
    }
  }
});

test('only static text is translated and language changes handle blocked storage and busy views', () => {
  const control = {};
  let change;
  control.addEventListener = (_, handler) => { change = handler; };
  const labels = ['Tüm yerler', 'Other', 'Kapat'].map((data, i) => ({ data, parentElement: { matches: () => i === 2 } }));
  let attr = 'Dil';
  const page = {
    documentElement: {}, getElementById: () => control, createTreeWalker: () => {
      const nodes = [...labels];
      return { nextNode: () => nodes.shift() };
    },
    querySelectorAll: () => [{ getAttribute: () => attr, setAttribute: (_, label) => { attr = label; } }],
    defaultView: { localStorage: {}, location: { reload() { this.called = true; } } },
  };
  let busy = true;
  let error;
  mountLanguage(page, () => !busy, message => { error = message; }, 'en-US');
  assert.deepEqual(labels.map(node => node.data), ['All places', 'Other', 'Kapat']);
  assert.equal(attr, 'Language');
  change();
  assert.equal(error, undefined);
  busy = false;
  change();
  assert.match(error, /save your language/);
  const saved = new Map();
  page.defaultView.localStorage.setItem = saved.set.bind(saved);
  control.value = 'tr';
  change();
  assert.equal(saved.get('placesvault:language'), 'tr');
  assert.equal(page.defaultView.location.called, true);
});

test('only an idle tab follows a different, valid language selected elsewhere', () => {
  let listener;
  let reloads = 0;
  let idle = false;
  followLanguage({
    addEventListener(type, handler) { assert.equal(type, 'storage'); listener = handler; },
    location: { reload() { reloads += 1; } },
  }, () => idle);
  const preference = { key: 'placesvault:language', newValue: 'en-US' };
  listener(preference);
  idle = true;
  listener({ ...preference, key: 'another setting' });
  listener({ ...preference, newValue: null });
  listener({ ...preference, newValue: 'tr' });
  assert.equal(reloads, 0);
  listener(preference);
  assert.equal(reloads, 1);
});
