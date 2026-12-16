import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupAge, backupContent, backupState, replaceWithBackup } from '../src/backup.mjs';
import { makePlace } from '../src/places.mjs';
import { zipFile } from './helpers/zip.mjs';
import { archive, changeStorageVersion, csv, map, notice } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';

const day = 24 * 60 * 60 * 1000;
const places = () => [makePlace({ name: 'First', mapsUrl: map(1), category: 'Kafeler' }), makePlace({ name: 'Second', mapsUrl: map(2) })];
const backupFile = (content, name = 'PlacesVault-yedek.json') => csv(typeof content === 'string' ? content : JSON.stringify(content), name);

test('backup age, staleness and due dates follow a weekly rhythm', () => {
  const now = Date.UTC(2026, 11, 13);
  assert.equal(backupAge(now, now), 'bugün');
  assert.equal(backupAge(now + 5000, now), 'bugün', 'A clock that runs behind must not show a future backup');
  assert.equal(backupAge(now - day, now), 'dün');
  assert.equal(backupAge(now - 13 * day, now), '13 gün önce');
  assert.equal(backupAge(now - 14 * day, now), '2 hafta önce');
  assert.equal(backupAge(now - 70 * day, now), '2 ay önce');
  const vault = { places: places(), categories: [] };
  assert.deepEqual(backupState({ ...vault, places: [] }, now), { lastAt: null, auto: false, stale: false, due: false });
  assert.deepEqual(backupState(vault, now), { lastAt: null, auto: false, stale: true, due: false });
  assert.equal(backupState({ ...vault, backup: { lastAt: now - 6 * day, auto: true } }, now).due, false);
  assert.deepEqual(backupState({ ...vault, backup: { lastAt: now - 7 * day, auto: true } }, now),
    { lastAt: now - 7 * day, auto: true, stale: true, due: true });
  assert.equal(backupState({ ...vault, backup: { lastAt: 'yesterday', auto: 'yes' } }, now).lastAt, null);
  const content = JSON.parse(backupContent(vault, now));
  assert.equal(content.exportedAt, now);
  assert.deepEqual(content.importHistory, []);
});

test('replacing with a backup keeps the first copy of each id and the archive backup settings', () => {
  const [first, second] = places();
  const replaced = replaceWithBackup({ places: [], categories: ['Old'], backup: { auto: true } }, {
    places: [first, { ...first, name: 'Copy' }, second], categories: ['Parks'], importHistory: [{ id: 'bad' }],
  });
  assert.deepEqual(replaced.places.map(place => place.name), ['First', 'Second']);
  assert.deepEqual(replaced.categories, ['Parks', 'Kafeler']);
  assert.deepEqual(replaced.importHistory, []);
  assert.deepEqual(replaced.backup, { auto: true });
});

test('the archive shows backup status, saves backups, and asks what to do only after reading the backup', async t => {
  const app = await archive(t, { vault: { places: places(), categories: ['Kafeler'] } });
  const { $, action, upload } = app;
  assert.equal($('storage-label').classList.contains('volatile'), true);
  assert.equal($('backup-status-detail').textContent, 'Henüz yedek yok');
  action('open-backup');
  assert.equal($('backup-dialog').open, true);
  assert.match($('backup-summary').textContent, /^Henüz yedek yok\. 2 yer yalnız bu tarayıcıda duruyor\.$/);
  assert.equal($('auto-backup-field').hidden, true, 'A web page cannot save weekly backups');
  action('open-backup');
  action('backup-now');
  await until(() => $('backup-status-detail').textContent === 'Son yedek bugün', 'The backup date was not recorded');
  assert.match(app.downloads.at(-1).file, /^PlacesVault-yedek-\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(JSON.parse(await app.downloads.at(-1).blob.text()).places.length, 2);
  assert.equal($('storage-label').classList.contains('volatile'), false);
  assert.match($('backup-summary').textContent, /^Son yedek: .* · bugün$/);
  assert.ok((await app.storage.read()).backup.lastAt);

  action('restore-pick');
  upload([backupFile({ type: 'FeatureCollection', features: [] }, 'Places.geojson')], 'restore-input');
  await until(() => /PlacesVault yedeği değil/.test($('backup-error').textContent), 'A non-backup file was accepted');
  upload([{ name: 'Huge.json', size: 25 * 1024 * 1024, text: async () => '' }], 'restore-input');
  await until(() => /24 MB/.test($('backup-error').textContent), 'An oversized backup was read');
  upload([], 'restore-input');
  const restored = makePlace({ name: 'From backup', mapsUrl: map(9) });
  const backup = { format: 'placesvault-v1', exportedAt: Date.UTC(2026, 0, 2), places: [restored, places()[0]], categories: ['Parks'] };
  upload([backupFile(backup)], 'restore-input');
  await until(() => !$('restore-confirm').hidden, 'The restore choices did not open');
  assert.equal($('backup-error').hidden, true);
  // Both choices say what they would change, and adding is the safe default.
  assert.equal($('restore-file').textContent, 'Yedekte 2 yer var (2 Ocak 2026).');
  assert.equal($('restore-merge-detail').textContent, '1 yer eklenir; şu anki yerlerin kalır.');
  assert.equal($('restore-summary').textContent, 'Sonradan eklenen 1 yer silinir. Önce şu anki arşivin yedeği iner.');
  assert.equal($('restore-merge').checked, true);
  assert.equal($('restore-apply').textContent, '1 yeri ekle');
  $('restore-replace').checked = true;
  app.fire($('restore-replace'), 'change');
  assert.equal($('restore-apply').textContent, 'Arşivi değiştir');
  assert.ok($('restore-apply').classList.contains('danger-strong'));
  action('restore-cancel');
  assert.equal($('restore-confirm').hidden, true);
  action('restore-apply');
  assert.equal((await app.storage.read()).places.length, 2, 'A cancelled replacement still changed the archive');
  upload([backupFile({ ...backup, exportedAt: undefined, places: [restored] })], 'restore-input');
  await until(() => !$('restore-confirm').hidden, 'The restore choices did not reopen');
  assert.equal($('restore-file').textContent, 'Yedekte 1 yer var.');
  assert.equal($('restore-summary').textContent, 'Sonradan eklenen 2 yer silinir. Önce şu anki arşivin yedeği iner.');
  assert.equal($('restore-merge').checked, true, 'Each new file starts from the safe choice');
  $('restore-replace').checked = true;
  app.fire($('restore-replace'), 'change');
  const downloadsBefore = app.downloads.length;
  action('restore-apply');
  // A second request while the first replacement is writing does nothing.
  const again = app.document.createElement('button');
  again.dataset.action = 'restore-apply';
  app.document.body.append(again);
  again.click();
  again.remove();
  await until(() => /Arşiv yedekteki haline döndü: 1 yer\. Önceki arşivin yedeği indirildi\./.test(notice(app)), 'The archive was not replaced');
  assert.equal($('backup-dialog').open, false);
  assert.match(app.downloads[downloadsBefore].file, /^PlacesVault-onceki-arsiv-/);
  assert.equal(JSON.parse(await app.downloads[downloadsBefore].blob.text()).places.length, 2);
  const vault = await app.storage.read();
  assert.deepEqual(vault.places.map(place => place.name), ['From backup']);
  assert.deepEqual(vault.categories, ['Parks']);
  assert.ok(vault.backup.lastAt);
});

test('adding a backup merges it through the usual import and says what was left out', async t => {
  const [first, second] = places();
  const app = await archive(t, { vault: { places: [first], categories: ['Kafeler'], deleted: [{ ...second, deletedAt: 1 }] } });
  const { $, action, upload } = app;
  action('open-backup');
  upload([backupFile({ format: 'placesvault-v1', places: [first, second], categories: [] })], 'restore-input');
  await until(() => !$('restore-confirm').hidden, 'The restore choices did not open');
  assert.equal($('restore-merge-detail').textContent, 'Yedekteki yerlerin hepsi arşivinde; notları ve kategorileri birleşir. Sildiğin 1 yer eklenmez.');
  assert.equal($('restore-summary').textContent, 'Arşivin yedekteki haline döner. Önce şu anki arşivin yedeği iner.');
  assert.equal($('restore-apply').textContent, 'Birleştir');
  action('restore-apply');
  assert.equal($('backup-dialog').open, false);
  await until(() => /1 kayıt eşleştirildi, 1 yer daha önce sildiğin için eklenmedi\./.test(notice(app)), 'The backup was not merged');
  assert.equal((await app.storage.read()).places.length, 1);
  action('restore-apply');
});

test('an empty archive cannot be backed up, replacing it skips the safety copy, and write failures are reported', async t => {
  const app = await archive(t);
  const { $, action, upload } = app;
  assert.equal($('storage-label').classList.contains('volatile'), false, 'An empty archive has nothing to warn about');
  action('open-backup');
  assert.match($('backup-summary').textContent, /Arşivin boş/);
  assert.equal($('backup-now').disabled, true);
  action('backup-now');
  assert.equal(app.downloads.length, 0);
  upload([backupFile({ format: 'placesvault-v1', places: [places()[0]], categories: [] })], 'restore-input');
  await until(() => !$('restore-confirm').hidden, 'The restore choices did not open');
  assert.equal($('restore-summary').textContent, 'Yedekteki yerler yüklenir.');
  $('restore-replace').checked = true;
  action('restore-apply');
  await until(() => /Arşiv yedekteki haline döndü: 1 yer\.$/.test(notice(app)), 'The empty archive was not restored');
  assert.equal(app.downloads.length, 0);

  action('open-backup');
  upload([backupFile({ format: 'placesvault-v1', places: [], categories: [] })], 'restore-input');
  await until(() => !$('restore-confirm').hidden, 'The restore choices did not open');
  assert.equal($('restore-apply').textContent, 'Birleştir');
  $('restore-replace').checked = true;
  await changeStorageVersion(app, t);
  action('restore-apply');
  await until(() => /Arşiv değiştirilemedi/.test($('backup-error').textContent), 'A failed replacement was not reported');
  assert.equal($('restore-apply').disabled, false);
  action('backup-now');
  await until(() => /yedek tarihi kaydedilemedi/.test(notice(app)), 'A failed backup date write was not reported');
  $('backup-dialog').close();
  action('restore-apply');
});

test('JSON exports and import reminders count as backups only for the real archive', async t => {
  const app = await archive(t);
  const { $, action, upload } = app;
  action('demo');
  action('export');
  action('export-json');
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal((await app.storage.read()).backup, undefined, 'A demo export must not count as a backup');
  action('exit-demo');
  upload([csv(`Name,Google Maps URL\nPark,${map(3)}`)]);
  await until(() => /1 yeni yer eklendi/.test(notice(app)), 'The import did not finish');
  const reminder = $('notice').querySelector('[data-action="backup-now"]');
  assert.ok(reminder, 'An import into an archive without a backup did not offer one');
  reminder.click();
  await until(() => /Yedek indirildi\. Dosyayı arşivinden ayrı/.test(notice(app)), 'The reminder did not save a backup');
  action('export');
  action('export-json');
  const exported = JSON.parse(await app.downloads.at(-1).blob.text());
  assert.equal(exported.places.length, 1);
  upload([csv(`Name,Google Maps URL\nGarden,${map(4)}`)]);
  await until(() => /1 yeni yer eklendi/.test(notice(app)) && /Garden/.test($('places-body').textContent), 'The second import did not finish');
  assert.equal($('notice').querySelector('[data-action="backup-now"]'), null, 'A fresh backup still triggered a reminder');
});

test('a temporary session explains how to keep its data', async t => {
  const app = await archive(t, { persistent: false });
  assert.equal(app.$('storage-mode').textContent, 'Geçici oturum');
  assert.match(app.$('storage-label').title, /Sayfayı kapatınca yerlerin silinir/);
  assert.equal(app.$('backup-status-detail').textContent, 'Kapatmadan önce yedek indir');
  assert.equal(app.$('storage-label').classList.contains('volatile'), true);
});

function extensionChrome({ granted = true, downloadFailure = false } = {}) {
  const calls = { requested: 0, removed: 0, downloads: [] };
  const chrome = {
    storage: { session: { get: async () => ({}), remove: async () => {} } },
    permissions: {
      request: async () => {
        calls.requested += 1;
        if (granted instanceof Error) throw granted;
        if (granted) chrome.downloads = downloads;
        return granted;
      },
      remove: async () => {
        calls.removed += 1;
        delete chrome.downloads;
        throw new Error('test removal failure');
      },
    },
  };
  const downloads = { download: async options => {
    if (downloadFailure) throw new Error('test download failure');
    calls.downloads.push(options);
    return 1;
  } };
  return { chrome, calls, grant: () => { chrome.downloads = downloads; } };
}
const extensionUrl = 'chrome-extension://fixture/extension/archive.html';

test('the extension saves a weekly backup when one is due and asks for the downloads permission first', async t => {
  await t.test('due backup on open', async t => {
    const { chrome, calls, grant } = extensionChrome();
    grant();
    const app = await archive(t, { url: extensionUrl, chrome, vault: { places: places(), categories: [], backup: { auto: true, lastAt: Date.now() - 8 * day } } });
    await until(() => /Haftalık yedek İndirilenler\/PlacesVault klasörüne kaydedildi/.test(notice(app)), 'A due weekly backup was not saved');
    assert.match(calls.downloads[0].filename, /^PlacesVault\/PlacesVault-yedek-\d{4}-\d{2}-\d{2}\.json$/);
    assert.deepEqual([calls.downloads[0].conflictAction, calls.downloads[0].saveAs], ['uniquify', false]);
    assert.equal(app.$('backup-status-detail').textContent, 'Son yedek bugün');
    app.upload([csv(`Name,Google Maps URL\nPark,${map(3)}`)]);
    await until(() => /1 yeni yer eklendi/.test(notice(app)), 'The import did not finish');
    assert.equal(calls.downloads.length, 1, 'A recent weekly backup was repeated');
    assert.equal(app.$('health-backup-detail').textContent, 'Son yedek bugün · Her hafta otomatik');
  });

  await t.test('permission refused, granted and withdrawn', async t => {
    const refused = extensionChrome({ granted: false });
    const app = await archive(t, { url: extensionUrl, chrome: refused.chrome, vault: { places: places(), categories: [] } });
    const { $, action, fire } = app;
    assert.equal($('health-backup-detail').textContent, 'Tarayıcı verisi silinirse yerlerin de gider. Her hafta otomatik yedeklemeyi açabilirsin.');
    action('open-backup');
    assert.equal($('auto-backup-field').hidden, false);
    $('auto-backup').checked = true;
    fire($('auto-backup'), 'change');
    await until(() => /indirme iznine ihtiyaç var/.test($('backup-error').textContent), 'A refused permission was not explained');
    assert.equal($('auto-backup').checked, false);
    refused.chrome.permissions.request = async () => { throw new Error(''); };
    $('auto-backup').checked = true;
    fire($('auto-backup'), 'change');
    await until(() => $('backup-error').textContent === 'Ayar kaydedilemedi.', 'A permission failure without a message was not explained');
    refused.chrome.permissions.request = async () => { refused.grant(); return true; };
    $('auto-backup').checked = true;
    fire($('auto-backup'), 'change');
    await until(() => refused.calls.downloads.length === 1, 'Turning on weekly backups did not save the first one');
    assert.equal((await app.storage.read()).backup.auto, true);
    assert.equal($('backup-error').hidden, true);
    $('auto-backup').checked = false;
    fire($('auto-backup'), 'change');
    await until(() => refused.calls.removed === 1, 'Turning off weekly backups kept the downloads permission');
    await until(async () => (await app.storage.read()).backup.auto === false, 'Weekly backups were not turned off');
    app.close('backup-dialog');
    action('open-health');
    assert.equal($('health-backup-detail').textContent, 'Son yedek bugün · Otomatik yedek kapalı');
  });

  await t.test('failed download and demo mode', async t => {
    const failing = extensionChrome({ downloadFailure: true });
    failing.grant();
    const app = await archive(t, { url: extensionUrl, chrome: failing.chrome, vault: { places: places(), categories: [], backup: { auto: true } } });
    await until(() => /Haftalık yedek alınamadı/.test(notice(app)), 'A failed weekly backup was not reported');
    const demo = extensionChrome();
    const empty = await archive(t, { url: extensionUrl, chrome: demo.chrome });
    empty.action('demo');
    empty.action('open-backup');
    empty.$('auto-backup').checked = true;
    empty.fire(empty.$('auto-backup'), 'change');
    await until(async () => (await empty.storage.read()).backup?.auto === true, 'The setting was not saved in demo mode');
    assert.equal(demo.calls.downloads.length, 0, 'Demo places were backed up');
  });
});

test('a Takeout ZIP without saved lists or starred places explains what to select', async t => {
  const app = await archive(t, { vault: { places: [], categories: [] } });
  const { $, upload, close } = app;
  const starredOnly = zipFile([['Takeout/Maps (your places)/Saved Places.json', JSON.stringify({ type: 'FeatureCollection', features: [
    { type: 'Feature', geometry: { type: 'Point', coordinates: [-3, 40] }, properties: { Title: 'Starred', 'Google Maps URL': map(5) } }] })]], 'takeout-1.zip');
  upload([starredOnly], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  assert.match($('takeout-missing').textContent, /^Bu ZIP’te kaydedilen listelerin yok\. .*Saved \(Kaydedilenler\).*Ardından yeni ZIP’i/);
  assert.doesNotMatch($('takeout-missing').textContent, /Maps \(your places\)/);
  close('takeout-dialog');
  const listsOnly = zipFile([['Takeout/Saved/Weekend.csv', `Title,URL,Note,Tags,Comment\nPark,${map(6)},,,`]], 'takeout-2.zip');
  upload([listsOnly], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  assert.match($('takeout-missing').textContent, /^Bu ZIP’te yıldızlı yerlerin ve değerlendirmelerin yok\. .*Maps \(your places\)/);
  close('takeout-dialog');
  const reviews = zipFile([['Takeout/Saved/Weekend.csv', `Title,URL,Note,Tags,Comment\nPark,${map(6)},,,`],
    ['Takeout/Maps (your places)/Reviews.json', JSON.stringify({ type: 'FeatureCollection', features: [] })]], 'takeout-3.zip');
  upload([reviews], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The Takeout preview did not open');
  assert.equal($('takeout-missing').hidden, true);
  close('takeout-dialog');
  upload([csv(`Title,URL,Note,Tags,Comment\nPark,${map(6)},,,`, 'Weekend.csv')], 'takeout-input');
  await until(() => $('takeout-dialog').open, 'The CSV preview did not open');
  assert.equal($('takeout-missing').hidden, true, 'A single CSV is not a Takeout ZIP');
});
