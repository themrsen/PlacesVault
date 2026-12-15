import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { archive, changeStorageVersion, map } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const message = app => app.$('notice').querySelector('p')?.textContent;
const synthetic = (app, action) => {
  const button = app.document.createElement('button');
  button.type = 'button';
  button.dataset.action = action;
  app.document.body.append(button);
  button.click();
  button.remove();
};
const pair = (name, id, details = {}) => [
  makePlace({ name, mapsUrl: map(id), lists: ['Pizza'], rating: '4.7', reviewCount: '1234', address: 'Calle 1', ...details }),
  makePlace({ name: `${name} old`, mapsUrl: map(id), lists: ['Madrid'], note: 'Old note' }),
];

test('the duplicates dialog merges selected groups and undoes the merge', async t => {
  const [forno, fornoOld] = pair('Forno Rosso', 1, { category: 'Pizza', visitStatus: 'visited' });
  const [luna, lunaOld] = pair('Luna Trattoria', 2, { rating: '4.2', reviewCount: '', address: '', city: 'Madrid' });
  const single = makePlace({ name: 'Single', mapsUrl: map(3) });
  const app = await archive(t, { vault: { places: [forno, fornoOld, luna, lunaOld, single], categories: ['Pizza'] } });
  const { $, action, fire } = app;

  assert.equal($('find-duplicates').hidden, false);
  assert.equal($('duplicates-title').textContent, '2 yer birden fazla kez kayıtlı');
  assert.equal($('find-duplicates').getAttribute('aria-label'), 'Kopyaları birleştir, 2 yer');
  synthetic(app, 'merge-duplicates');
  action('find-duplicates');
  action('find-duplicates');
  assert.match($('duplicates-caption').textContent, /aynı yeri gösteren 2 kayıt grubu var/);
  assert.equal($('duplicates-close').textContent, 'Vazgeç');
  const [first, second] = $('duplicates-list').children;
  assert.equal(first.querySelector('strong').textContent, 'Forno Rosso');
  assert.equal(first.querySelector('.duplicate-primary').textContent, 'Kalacak kayıt');
  assert.deepEqual([...first.querySelectorAll('small')].map(item => item.textContent), [
    'Liste: Pizza · Kategori: Pizza · Ziyaret edildi · Puan 4.7 (1234) · Calle 1', 'Liste: Madrid · Not var',
  ]);
  assert.equal(second.querySelector('small').textContent, 'Liste: Pizza · Puan 4.2 · Madrid');

  const boxes = [...$('duplicates-list').querySelectorAll('[data-duplicate-group]')];
  for (const box of boxes) {
    box.checked = false;
    fire(box, 'change');
  }
  assert.equal($('duplicates-save').disabled, true);
  synthetic(app, 'merge-duplicates');
  assert.equal($('duplicates-dialog').open, true);
  boxes[0].checked = true;
  fire(boxes[0], 'change');
  assert.equal($('duplicates-save').disabled, false);
  action('merge-duplicates', $('duplicates-dialog'));
  await until(() => message(app) === '1 kopya grubu birleştirildi, 1 fazla kayıt kaldırıldı.', 'The selected group was not merged');
  assert.equal($('duplicates-dialog').open, false);
  const merged = (await app.storage.read()).places;
  assert.equal(merged.length, 4);
  const kept = merged.find(place => place.id === forno.id);
  assert.deepEqual(kept.lists, ['Pizza', 'Madrid']);
  assert.equal(kept.note, 'Old note');
  assert.equal($('duplicates-title').textContent, '1 yer birden fazla kez kayıtlı');

  action('undo-merge');
  await until(() => message(app) === 'Birleştirme geri alındı.', 'The merge was not undone');
  assert.equal((await app.storage.read()).places.length, 5);
  assert.equal($('duplicates-title').textContent, '2 yer birden fazla kez kayıtlı');
  synthetic(app, 'undo-merge');

  action('find-duplicates');
  action('merge-duplicates', $('duplicates-dialog'));
  await until(() => /^2 kopya grubu birleştirildi, 2 fazla kayıt kaldırıldı\.$/.test(message(app)), 'Both groups were not merged');
  assert.equal($('find-duplicates').hidden, true);
  await app.storage.update(vault => ({ places: vault.places.map(place => place.id === luna.id ? { ...place, note: 'Edited elsewhere' } : place) }));
  action('undo-merge');
  await until(() => message(app) === '1 grup ayrıldı. Sonradan değişen 1 kayıt olduğu gibi bırakıldı.', 'A changed group was restored');
  assert.equal((await app.storage.read()).places.length, 4);
});

test('the duplicates dialog explains conflicts and skips groups that changed elsewhere', async t => {
  await t.test('only conflicts', async t => {
    const places = [
      makePlace({ name: 'Left', mapsUrl: map(5), placeId: 'ChIJleft' }),
      makePlace({ name: 'Right', mapsUrl: map(5), placeId: 'ChIJright' }),
      makePlace({ name: 'Pizza place', mapsUrl: map(6), category: 'Pizza' }),
      makePlace({ name: 'Dinner place', mapsUrl: map(6), category: 'Dinner' }),
    ];
    const app = await archive(t, { vault: { places, categories: ['Pizza', 'Dinner'] } });
    const { $, action } = app;
    action('find-duplicates');
    assert.equal($('duplicates-caption').textContent, 'Kendiliğinden birleştirilebilecek kopya yok. Aşağıdaki kayıtları elle kontrol et.');
    assert.equal($('duplicates-save').hidden, true);
    assert.equal($('duplicates-close').textContent, 'Kapat');
    assert.deepEqual([...$('duplicates-list').querySelectorAll('.duplicate-conflict')].map(item => item.textContent), [
      'Google kimlikleri tam uyuşmuyor; kayıtları elle kontrol et.',
      'Kişisel kategoriler farklı (Pizza, Dinner). Önce kayıtlardan birini düzenle.',
    ]);
    assert.equal($('duplicates-list').querySelector('.duplicate-primary'), null);
    assert.equal($('duplicates-list').querySelector('small').textContent, 'Ek ayrıntı yok');
    app.close('duplicates-dialog');
  });
  await t.test('stale selections', async t => {
    const [first, firstOld] = pair('First', 1);
    const [second, secondOld] = pair('Second', 2);
    const app = await archive(t, { vault: { places: [first, firstOld, second, secondOld], categories: [] } });
    const { $, action } = app;
    action('find-duplicates');
    await app.storage.update(vault => ({ places: vault.places.filter(place => place.id !== firstOld.id) }));
    action('merge-duplicates', $('duplicates-dialog'));
    await until(() => message(app) === '1 kopya grubu birleştirildi, 1 fazla kayıt kaldırıldı. Değişen 1 grup atlandı.', 'A stale group was not skipped');
    await app.storage.update(vault => ({ places: [...vault.places, firstOld, secondOld] }));
    await app.flush();
    action('find-duplicates');
    await app.storage.update(vault => ({ places: vault.places.filter(place => ![firstOld.id, secondOld.id].includes(place.id)) }));
    action('merge-duplicates', $('duplicates-dialog'));
    await until(() => message(app) === 'Seçilen kayıtlar bu arada değiştiği için birleştirme yapılmadı.', 'Changed groups were merged');
    assert.equal($('notice').classList.contains('warning'), true);
    assert.equal($('notice').querySelector('[data-action="undo-merge"]'), null);
  });
  await t.test('undo guards', async t => {
    const app = await archive(t, { vault: { places: pair('Guarded', 1), categories: [] } });
    const { $, action } = app;
    action('find-duplicates');
    action('merge-duplicates', $('duplicates-dialog'));
    await until(() => /birleştirildi/.test(message(app)), 'Fixture merge failed');
    action('demo');
    synthetic(app, 'undo-merge');
    action('exit-demo');
    synthetic(app, 'undo-merge');
    synthetic(app, 'undo-merge');
    await until(() => message(app) === 'Birleştirme geri alındı.', 'Undo did not run after leaving the demo');
    action('find-duplicates');
    action('merge-duplicates', $('duplicates-dialog'));
    await until(() => /birleştirildi/.test(message(app)), 'Second merge failed');
    action('dismiss');
    synthetic(app, 'undo-merge');
    assert.equal((await app.storage.read()).places.length, 1);
  });
  await t.test('undo write when storage closed', async t => {
    const app = await archive(t, { vault: { places: pair('Closed', 1), categories: [] } });
    const { $, action } = app;
    action('find-duplicates');
    action('merge-duplicates', $('duplicates-dialog'));
    await until(() => /birleştirildi/.test(message(app)), 'Fixture merge failed');
    await changeStorageVersion(app, t);
    action('undo-merge');
    await until(() => message(app) === 'Birleştirme geri alınamadı.', 'A failed undo was not reported');
    assert.ok($('notice').querySelector('[data-action="undo-merge"]'));
  });
});
