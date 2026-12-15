import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlace } from '../src/places.mjs';
import { archive } from './helpers/archive.mjs';

const press = (app, target, key, options = {}) => {
  const event = new app.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event);
  return event;
};

test('the slash key focuses search only when nobody is typing and no dialog is open', async t => {
  const app = await archive(t, { vault: { places: [makePlace({ name: 'Harbour cafe', city: 'Porto' })], categories: [] } });
  const { $, document, action, close } = app;

  assert.equal(press(app, document.body, 'a').defaultPrevented, false);
  assert.equal(press(app, document.body, '/', { ctrlKey: true }).defaultPrevented, false);
  const jump = press(app, document.body, '/');
  assert.equal(jump.defaultPrevented, true);
  assert.equal(document.activeElement, $('search'));

  assert.equal(press(app, $('search'), '/').defaultPrevented, false, 'Typing a slash in a field must stay possible');
  $('search').blur();
  action('open-health');
  assert.equal(press(app, document.body, '/').defaultPrevented, false);
  close('health-dialog');
  $('collection').hidden = true;
  assert.equal(press(app, document.body, '/').defaultPrevented, false);
});

test('rows keep details on one line with badges beside the name', async t => {
  const place = makePlace({
    name: 'Old mill', rating: 4.5, reviewCount: 1200, sourceCategory: 'Museum', visitStatus: 'visited',
    personalTags: ['Rainy day'], address: 'Mill road 1, Ghent', sourceStatus: 'closed_permanently',
  });
  const app = await archive(t, { vault: { places: [place], categories: [] } });
  const [row] = app.visibleRows();
  const heading = row.querySelector('.place-heading');
  assert.equal(heading.querySelector('strong').textContent, 'Old mill');
  assert.equal(heading.querySelector('.place-source-status').textContent, 'Kalıcı olarak kapalı');
  const meta = row.querySelector('.place-meta');
  // The address lives in the place's details; the row stays short.
  assert.equal(meta.title, '★ 4,5 · 1.200 yorum · Museum · Ziyaret edildi · Rainy day');
});
