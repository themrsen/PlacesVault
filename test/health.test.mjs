import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { archive, map } from './helpers/archive.mjs';

test('archive health counts what needs attention and each row opens its fix', async t => {
  const places = [
    makePlace({ name: 'Copy', mapsUrl: map(1), sourceCategory: 'Kafe' }),
    makePlace({ name: 'Copy', mapsUrl: map(1) }),
    makePlace({ name: 'Closed', mapsUrl: map(2), sourceStatus: 'closed_permanently', category: 'Akşam' }),
    makePlace({ name: 'Gone', mapsUrl: map(3), sourceStatus: 'removed', category: 'Akşam' }),
    makePlace({ name: 'Paused', mapsUrl: map(5), sourceStatus: 'closed_temporarily', category: 'Akşam', latitude: 41, longitude: 2, rating: '4', reviewCount: '2', sourceCategory: 'Bar' }),
    makePlace({ name: 'Auto', mapsUrl: map(4), category: 'Kafeler', categoryNew: true, latitude: 40, longitude: -3, rating: '4.5', reviewCount: '10', sourceCategory: 'Kafe' }),
  ];
  const app = await archive(t, { vault: { places, categories: ['Akşam', 'Kafeler'] } });
  const { $, action, document } = app;
  assert.equal($('health-button').hidden, false);
  assert.equal($('health-count').textContent, '5', 'Backup, copies, automatic categories, suggestions and closed places');
  assert.equal($('health-ok').hidden, true, 'The check mark waits until nothing needs attention');
  assert.equal($('health-button').getAttribute('aria-label'), 'Arşiv sağlığı, 5 konu');
  action('open-health');
  action('open-health');
  assert.equal($('health-dialog').open, true);
  assert.equal($('health-caption').textContent, 'Bakman gereken 5 şey var.');
  assert.equal($('health-backup-title').textContent, 'Henüz yedek yok');
  assert.equal($('health-backup-detail').textContent, 'Tarayıcı verisi silinirse yerlerin de gider.');
  assert.equal($('health-backup').classList.contains('attention'), true);
  assert.equal($('duplicates-title').textContent, '1 yer birden fazla kez kayıtlı');
  assert.equal($('health-auto-title').textContent, '1 otomatik kategori onay bekliyor');
  assert.equal($('health-uncategorized-title').textContent, '2 yer kategorisiz');
  assert.equal($('health-uncategorized-detail').textContent, '1 yer için önerim var');
  assert.equal($('suggest-categories').hidden, false);
  assert.equal($('view-uncategorized').hidden, true);
  // Places Google reports as closed come first, each as a sentence with its own filter.
  const statuses = [...$('health-status').children];
  assert.deepEqual(statuses.map(row => row.querySelector('strong').textContent),
    ['1 yer kalıcı olarak kapanmış', '1 yer artık Haritalar’da yok', '1 yer geçici olarak kapalı']);
  assert.ok(statuses.every(row => row.classList.contains('attention')));
  // Missing details sit in one folded group that counts places, not gaps, and offers one way to fill them.
  assert.equal($('health-gaps').hidden, false);
  assert.equal($('health-gaps').open, false);
  assert.equal($('health-gaps-title').textContent, '4 yerde eksik bilgi var');
  assert.deepEqual([...$('health-details').children].map(row => row.querySelector('span').textContent),
    ['4 yerin konumu yok', '4 yerin puanı yok', '4 yerin yorum sayısı yok', '3 yerin Google türü yok']);
  assert.equal($('complete-details').textContent, 'Takeout ile tamamla');
  assert.match($('health-gaps-hint').textContent, /Takeout/);
  $('complete-details').click();
  assert.equal($('health-dialog').open, false);
  assert.equal($('import-dialog').open, true);
  app.close('import-dialog');
  action('open-health');
  $('health-status').querySelector('[data-filter="removed"]').click();
  assert.equal(app.visibleRows().length, 1);
  action('open-health');

  $('health-details').querySelector('[data-filter="coordinates"]').click();
  assert.equal($('health-dialog').open, false, 'The overview must close before its fix opens');
  assert.equal($('completeness').value, 'coordinates');
  assert.equal(app.visibleRows().length, 4);
  assert.match(app.window.location.hash, /kayit=coordinates/);
  action('open-health');
  $('health-auto').querySelector('[data-view="auto"]').click();
  assert.equal($('view-title').textContent, 'Otomatik atananlar');
  action('open-health');
  action('close', $('health-dialog'));
  assert.equal($('health-dialog').open, false);
  action('open-health');
  $('find-duplicates').click();
  assert.equal($('health-dialog').open, false);
  assert.equal($('duplicates-dialog').open, true);
  // A screen opened from the health overview leads back to it.
  assert.equal($('duplicates-dialog').querySelector('.dialog-back').hidden, false);
  action('back-to-health', $('duplicates-dialog'));
  assert.equal($('duplicates-dialog').open, false);
  assert.equal($('health-dialog').open, true);
  assert.equal($('duplicates-dialog').querySelector('.dialog-back').hidden, true);
  $('health-backup').querySelector('[data-action="open-backup"]').click();
  assert.equal($('backup-dialog').open, true);
  app.close('backup-dialog');
  // Opened from the sidebar, the same screen has nothing to go back to.
  action('open-backup');
  assert.equal($('backup-dialog').querySelector('.dialog-back').hidden, true);
  app.close('backup-dialog');
  document.querySelector('[data-action="demo"]')?.click();
});

test('a tidy archive reports nothing to fix, and the demo hides the backup row', async t => {
  const tidy = makePlace({ name: 'Tidy', mapsUrl: map(9), category: 'Akşam', latitude: 40, longitude: -3, rating: '4.1', reviewCount: '3', sourceCategory: 'Bar' });
  const app = await archive(t, { vault: { places: [tidy], categories: ['Akşam'], backup: { lastAt: Date.now() } } });
  const { $ } = app;
  assert.equal($('health-count').hidden, true);
  assert.equal($('health-ok').hidden, false);
  assert.equal($('health-button').getAttribute('aria-label'), 'Arşiv sağlığı');
  assert.equal($('health-caption').textContent, 'Arşivinde dikkat gerektiren bir şey yok.');
  assert.equal($('health-backup-detail').textContent, 'Son yedek bugün');
  assert.equal($('health-gaps').hidden, true);
  assert.equal($('health-status').hidden, true);
  assert.equal($('health-uncategorized').hidden, true);
  const empty = await archive(t);
  assert.equal(empty.$('health-button').hidden, true);
  empty.action('demo');
  assert.equal(empty.$('health-backup').hidden, true);
  assert.equal(empty.$('health-uncategorized-detail').textContent, 'Şu an önerim yok; yapay zekaya sorabilir ya da kategoriyi elle seçebilirsin.');
  // With nothing to propose, the row leads to the places or to an AI assistant instead of an empty preview.
  assert.equal(empty.$('suggest-categories').hidden, true);
  assert.equal(empty.$('health-ai').hidden, false);
  empty.action('open-health');
  empty.$('view-uncategorized').click();
  assert.equal(empty.$('health-dialog').open, false);
  assert.equal(empty.$('view-title').textContent, 'Kategorisiz');
});

test('in the extension, missing details are filled from Maps', async t => {
  const app = await archive(t, { url: 'chrome-extension://fixture/extension/archive.html', vault: { places: [makePlace({ name: 'Bare', category: 'Akşam' })], categories: ['Akşam'] } });
  assert.equal(app.$('complete-details').textContent, 'Haritalar’dan tamamla');
  assert.match(app.$('health-gaps-hint').textContent, /Haritalar’dan yeniden aktarınca/);
});
