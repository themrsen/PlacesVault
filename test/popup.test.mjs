import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { captureKey } from '../extension/context.mjs';
import { setGlobals, until } from './helpers/environment.mjs';

const html = await readFile(new URL('../extension/popup.html', import.meta.url), 'utf8');
let instance = 0;

async function popup(t, { url = 'https://www.google.com/maps/', status, unavailable = false, scripting, duringStartup } = {}) {
  const { window } = new JSDOM(html);
  t.after(() => window.close());
  let onChanged;
  let receive;
  let response = { ok: true };
  let closed = 0;
  const requests = [];
  const chrome = { scripting,
    runtime: { onMessage: { addListener: fn => { receive = fn; } }, sendMessage: async message => {
      requests.push(message);
      if (message.type === 'capture-status') {
        duringStartup?.(onChanged);
        return { status };
      }
      return response;
    } },
    tabs: { query: async () => {
      if (unavailable) throw new Error('test tab unavailable');
      return [{ id: 5, url }];
    } },
    storage: { session: { onChanged: { addListener: listener => { onChanged = listener; } } } },
  };
  setGlobals(t, { chrome, document: window.document, window: { close: () => { closed += 1; } } });
  await import(`../extension/popup.mjs?test=${instance += 1}`);
  const $ = id => window.document.getElementById(id);
  await until(() => (unavailable || (status && !duringStartup)) ? $('status').dataset.phase === (unavailable ? 'error' : status.phase) :
    Boolean(window.document.body.dataset.context), 'Popup did not initialize');
  return {
    $, requests, receive, update: newValue => onChanged({ [captureKey]: { newValue } }),
    unrelated: () => onChanged({ unrelated: { newValue: 'ignore' } }),
    setResponse: value => { response = value; },
    get closed() { return closed; },
  };
}

test('popup state table controls status text, progress, and action availability', async t => {
  const ui = await popup(t);
  const { $, update } = ui;
  assert.equal($('capture').hidden, false);
  // On Maps the first step is done and the steps point at opening a list and starting.
  assert.deepEqual(['step-open', 'step-list', 'step-capture'].map(id => $(id).dataset.state), ['done', 'current', undefined]);
  assert.equal($('steps').hidden, false);
  const cases = [
    [{ phase: 'running', expected: 9 }, /0 \/ 9 yer okundu\. Sekmeyi açık tut/, true, false],
    [{ phase: 'running', waiting: true }, /kalan yerleri yüklüyor/, true, false],
    [{ phase: 'running', restarted: true }, /baştan okunuyor/, true, false],
    [{ phase: 'running', stage: 'reading', found: 4, canPause: true }, /kontrol ediliyor: 4 yer/, false, false],
    [{ phase: 'running', stage: 'locations', found: 4 }, /4 yer okundu\. Konumlar ve harita bağlantıları alınıyor/, false, false],
    [{ phase: 'running', stage: 'details', found: 4, detailAttempted: 2, detailTotal: 4 }, /Eksik konumlar için yerler tek tek açılıyor: 2 \/ 4/, false, false],
    [{ phase: 'running', stage: 'details', detailTotal: 0 }, /0 \/ 0/, true, false],
    [{ phase: 'running', stage: 'details', found: 3, detailAttempted: 1, detailTotal: 3, keyless: true },
      /^3 yer okundu\. Google bu listenin konumlarını toplu vermiyor; yerler tek tek açılıyor: 1 \/ 3\.$/, false, false],
    [{ phase: 'running', found: 4, resuming: true }, /Kaldığın yer/, true, false],
    [{ phase: 'running', found: 4, pausing: true }, /Taslak bu cihaza/, false, true],
    [{ phase: 'running', found: 4, finishing: true }, /arşive kaydediliyor/, false, true],
  ];
  assert.equal($('guide').hidden, true, 'With nothing to report, the steps say it all');
  assert.ok($('capture').disabled && $('capture-all').disabled);
  assert.equal($('archive').disabled, false);
  for (const [status, message, finishDisabled, stopDisabled] of cases) {
    update(status);
    assert.equal($('guide').hidden, true);
    assert.equal($('steps').hidden, !status.name);
    assert.equal($('clear-status').hidden, true, 'A running capture cannot be put away');
    assert.equal($('status-hint').hidden, Boolean(status.finishing || status.pausing));
    assert.deepEqual([$('stop').hidden, $('stop').disabled, $('stop-choices').hidden], [false, stopDisabled, true],
      'A running capture offers one stop button and keeps its choices closed');
    assert.deepEqual([$('archive').hidden, $('history').hidden], [true, true], 'Navigation waits until the capture ends');
    assert.match($('status-detail').textContent, message);
    assert.equal($('capture').hidden, true);
    assert.equal($('finish').disabled, finishDisabled);
    assert.equal($('progress').hasAttribute('value'), status.stage === 'details' && status.detailTotal > 0);
  }
  update({ phase: 'paused', canResume: true, found: 2, expected: 4 });
  assert.equal($('resume').hidden, false);
  assert.match($('status-detail').textContent, /2 \/ 4 yer okundu/);
  assert.equal($('clear-status').hidden, true, 'A draft that can continue is not put away from the card');
  update({ phase: 'paused', canResume: true, found: 0, name: 'An earlier list', message: 'A saved draft' });
  assert.equal($('status-title').textContent, 'An earlier list');
  assert.deepEqual([$('status-badge').hidden, $('status-badge').textContent], [false, 'Duraklatıldı']);
  assert.match($('status-detail').textContent, /A saved draft/);
  ui.unrelated();
  assert.equal($('status').dataset.phase, 'paused');
  update({ phase: 'partial', found: 2, expected: 4, duplicates: 1, pending: 1, unseen: 1, closed: 1, detailsRead: 2, suggested: 2, forgotten: 3,
    coverage: { total: 2, incomplete: 1, missing: { coordinates: 1 } }, message: 'A partial list' });
  assert.match($('status-summary').textContent, /Henüz okunamayan2/);
  assert.match($('status-summary').textContent, /Atlanan tekrar satırları1/);
  assert.match($('status-summary').textContent, /Eşleşmesi belirsiz olan1/);
  assert.match($('status-summary').textContent, /Listede artık görünmeyen1/);
  assert.match($('status-summary').textContent, /Haritalar’da kapanmış1/);
  assert.match($('status-summary').textContent, /Kategorisi önerilebilecek2/);
  assert.match($('status-summary').textContent, /Daha önce sildiğin için eklenmeyen3/);
  assert.match($('status-coverage-summary').textContent, /Koordinat1 yerde yok/);
  assert.equal($('status-coverage-title').textContent, 'Eksik bilgi: 1 yer');
  assert.match($('status-coverage-detail').textContent, /Arşiv sağlığı/);
  assert.doesNotMatch($('status-summary').textContent, /Zaten arşivde/, 'An empty merge count is noise');
  update({ phase: 'done', found: 1, merged: 1, coverage: { total: 1, incomplete: 0, missing: {} } });
  assert.match($('status-summary').textContent, /Zaten arşivde olan1/);
  assert.equal($('status-coverage-title').textContent, 'Tüm yerlerin bilgileri tam');
  assert.equal($('status-coverage-detail').textContent, '');
  assert.equal($('status').dataset.attention, 'false');
  update({ phase: 'done', found: 1, attention: true, coverage: { total: 1, incomplete: 1, missing: { coordinates: 1 } } });
  assert.equal($('status').dataset.attention, 'true', 'Unread locations turn the receipt into a warning');
  update({ phase: 'running', attention: true });
  assert.equal($('status').dataset.attention, 'false');
  update({ phase: 'done', found: 1, coverage: { total: 1, incomplete: 0, missing: {} } });
  assert.equal($('guide').hidden, true, 'The capture guide repeats under a finished receipt');
  assert.equal($('clear-status').hidden, false, 'A finished receipt can be put away');
  assert.equal($('status-badge').hidden, true, 'Without a list name the title already says how it went');
  assert.equal($('archive').className, 'primary');
  assert.equal($('capture').className, 'secondary');
  assert.equal($('capture').textContent, 'Listeyi aktar');
  update({ phase: 'partial', found: 3, expected: 2, rejected: true });
  assert.equal($('status-title').textContent, 'Sayı uyuşmadı');
  assert.equal($('status-coverage').hidden, true);
  assert.doesNotMatch($('status-summary').textContent, /eklenen/);
  update({ phase: 'cancelled' });
  assert.equal($('status-title').textContent, 'Aktarma durduruldu');
  assert.equal($('capture').textContent, 'Listeyi aktar');
  update({ phase: 'cancelled', name: 'Weekend' });
  assert.deepEqual([$('status-title').textContent, $('status-badge').textContent], ['Weekend', 'Durduruldu']);
  update({ phase: 'running', name: 'Weekend', finishing: true });
  assert.equal($('status-badge').textContent, 'Kaydediliyor');
  update({ phase: 'running', name: 'Weekend', pausing: true });
  assert.equal($('status-badge').textContent, 'Duraklatılıyor');
  update({ phase: 'running', name: 'Weekend' });
  assert.equal($('status-badge').textContent, 'Aktarılıyor');
  update({ phase: 'error', message: 'Test failure' });
  assert.equal($('status-detail').textContent, 'Test failure');
  update(undefined);
  assert.equal($('status').hidden, true);
  assert.equal($('steps').hidden, false, 'Without a result the steps come back');
});

test('popup forwards each authorized action, recovers from failures, and closes on archive navigation', async t => {
  const ui = await popup(t, { scripting: { executeScript: async () => [{ result: 'list' }] } });
  const { $, update, requests } = ui;
  ui.setResponse({ ok: false, message: 'Open a list' });
  $('capture').click();
  await until(() => $('guide').textContent === 'Open a list', 'Popup did not surface the capture error');
  assert.equal($('guide').classList.contains('is-error'), true);
  ui.setResponse(undefined);
  $('capture').click();
  await until(() => /İşlem tamamlanamadı/.test($('guide').textContent), 'The popup did not show an empty-response error');
  update({ phase: 'running' });
  ui.setResponse({ ok: false, message: 'Could not cancel' });
  $('cancel').click();
  await until(() => $('guide').textContent === 'Could not cancel', 'A failed action during a capture was not shown');
  assert.equal($('guide').hidden, false, 'Errors must stay visible while the guide is hidden during a capture');
  ui.setResponse({ ok: true });
  for (const [id, type, status] of [
    ['capture', 'start-capture', undefined], ['resume', 'resume-capture', { phase: 'paused', canResume: true }],
    ['pause', 'pause-capture', { phase: 'running', canPause: true }], ['cancel', 'cancel-capture', { phase: 'running' }],
    ['finish', 'finish-capture', { phase: 'running', found: 1 }],
    ['archive', 'open-archive', undefined], ['history', 'open-history', undefined],
  ]) {
    update(status);
    $(id).click();
    assert.deepEqual(requests.at(-1), { type, tabId: 5 });
    await until(() => !$('archive').disabled && !$('resume').disabled, 'Popup remained busy');
  }
  assert.equal(ui.closed, 2);
  update({ phase: 'done', found: 2 });
  $('clear-status').click();
  assert.deepEqual(requests.at(-1), { type: 'clear-status', tabId: 5 });
  await until(() => $('status').hidden, 'The receipt stayed after it was put away');
  assert.equal($('capture').ownerDocument.activeElement, $('capture'), 'Focus moves to the next step after the receipt closes');
  update({ phase: 'paused', canResume: true });
  const before = requests.length;
  $('discard').click();
  assert.equal(requests.length, before);
  assert.equal($('discard').hidden, true);
  assert.equal($('discard-confirm').hidden, false);
  $('discard-keep').click();
  assert.equal($('discard-confirm').hidden, true);
  assert.equal($('discard').hidden, false);
  assert.equal(requests.length, before);
  $('discard').click();
  $('discard-accept').click();
  assert.equal(requests.at(-1).type, 'discard-checkpoint');
});

test('popup handles startup failure and provides a Maps shortcut on non-Maps tabs', async t => {
  await t.test('not on Google Maps', async t => {
    const { $, update } = await popup(t, { url: 'https://example.test/' });
    assert.equal($('capture').disabled, true);
    assert.equal($('open-maps').hidden, false);
    assert.deepEqual(['step-open', 'step-list', 'step-capture'].map(id => $(id).dataset.state), ['current', undefined, undefined]);
    assert.equal($('open-maps').className, 'primary');
    update({ phase: 'done', found: 1 });
    assert.deepEqual([$('archive').className, $('open-maps').className], ['primary', 'secondary'], 'Only one button is filled');
    update({ phase: 'paused', canResume: true });
    assert.equal($('guide').textContent, 'Devam etmek için Haritalar’da aynı listeyi aç.');
  });
  await t.test('tab query failed', async t => {
    const { $ } = await popup(t, { unavailable: true });
    assert.equal($('status').dataset.phase, 'error');
    assert.match($('status-detail').textContent, /tekrar aç/);
  });
});

test('popup fills missing counters with zero and ignores a second action while one is being sent', async t => {
  const ui = await popup(t, { scripting: { executeScript: async () => [{ result: 'list' }] } });
  const { $, update, requests } = ui;
  update({ phase: 'running', stage: 'details', detailTotal: 3 });
  assert.equal($('progress').value, 0);
  assert.match($('status-detail').textContent, /0 yer okundu\. Eksik konumlar için yerler tek tek açılıyor: 0 \/ 3/);
  update({ phase: 'running', stage: 'reading' });
  assert.match($('status-detail').textContent, /kontrol ediliyor: 0 yer/);
  update({ phase: 'running', stage: 'locations' });
  assert.match($('status-detail').textContent, /^0 yer okundu\. Konumlar/);
  update({ phase: 'paused', canResume: true, expected: 4 });
  assert.match($('status-detail').textContent, /0 \/ 4 yer okundu/);
  update(undefined);
  const before = requests.length;
  $('archive').click();
  assert.ok($('language').disabled && $('history').disabled && $('archive').disabled);
  $('archive').click();
  // A queued event can still reach the handler after the button is disabled.
  $('history').dispatchEvent(new ($('history').ownerDocument.defaultView.Event)('click'));
  assert.equal(requests.length, before + 1);
  await until(() => ui.closed === 1, 'Popup did not close after opening the archive');
});

test('a running capture shows one stop button and asks how to stop only when pressed', async t => {
  const ui = await popup(t, { scripting: { executeScript: async () => [{ result: 'list' }] } });
  const { $, update, requests } = ui;
  const focused = () => $('stop').ownerDocument.activeElement;
  update({ phase: 'running', stage: 'reading', found: 3, canPause: true });
  $('stop').click();
  assert.deepEqual([$('stop').hidden, $('stop-choices').hidden, $('pause').hidden], [true, false, false]);
  assert.equal($('finish').textContent, 'Okunan 3 yeri kaydet');
  assert.equal(focused(), $('finish'));
  $('stop-keep').click();
  assert.deepEqual([$('stop').hidden, $('stop-choices').hidden], [false, true]);
  assert.equal(focused(), $('stop'));
  update({ phase: 'running', found: 0 });
  $('stop').click();
  assert.deepEqual([$('finish').textContent, $('finish').disabled, $('pause').hidden], ['Okunanları kaydet', true, true]);
  assert.equal(focused(), $('stop-keep'), 'Enter must not throw away a capture by default');
  update({ phase: 'running', stage: 'details', found: 3, detailTotal: 3 });
  assert.equal($('stop-choices').hidden, false, 'Progress updates keep an open choice open');
  assert.equal($('finish').textContent, 'Ayrıntıları atla, kaydet');
  $('finish').click();
  assert.equal(requests.at(-1).type, 'finish-capture');
  assert.equal($('stop-choices').hidden, true);
  await until(() => !$('stop').disabled, 'The stop button stayed busy');
  $('stop').click();
  update({ phase: 'done', found: 3 });
  update({ phase: 'running' });
  assert.equal($('stop-choices').hidden, true, 'A new capture starts with the stop choice closed');
});

test('popup shows individual capture notes and explains blocked language storage', async t => {
  const { $ } = await popup(t, { status: { phase: 'done', notes: ['First.', 'Second.'], found: 1, added: 1 } });
  assert.match($('status-detail').textContent, /First\. Second\./);
  const selector = $('language');
  selector.value = 'en-US';
  selector.dispatchEvent(new selector.ownerDocument.defaultView.Event('change'));
  assert.equal(selector.value, 'tr');
  assert.match($('guide').textContent, /Dil tercihi/);
});

test('Escape backs out of inline choices and a rejected import prioritizes retry', async t => {
  const { $, update, requests } = await popup(t, { scripting: { executeScript: async () => [{ result: 'list' }] } });
  const doc = $('stop').ownerDocument;
  const key = value => doc.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: value, cancelable: true }));
  assert.ok(key('Escape'));
  assert.ok(key('Enter'));
  update({ phase: 'running' });
  $('stop').click();
  assert.equal(key('Escape'), false);
  assert.equal(doc.activeElement, $('stop'));
  $('stop').click();
  update({ phase: 'running', pausing: true });
  update({ phase: 'running', finishing: true });
  update({ phase: 'running' });
  assert.ok($('stop-choices').hidden);
  update({ phase: 'paused', canResume: true });
  $('discard').click();
  assert.equal(key('Escape'), false);
  assert.equal(doc.activeElement, $('discard'));
  assert.equal(requests.length, 1);
  update({ phase: 'partial', rejected: true, found: 5, expected: 4 });
  assert.equal($('capture').className, 'primary');
  assert.equal($('capture').textContent, 'Yeniden dene');
  assert.equal($('archive').className, 'secondary');
});

test('late popup responses cannot restore a dismissed receipt or hide a new import', async t => {
  const receipt = { phase: 'done', found: 5 };
  const ui = await popup(t, { status: receipt, duringStartup: emit => emit({ [captureKey]: { newValue: undefined } }) });
  const { $, update } = ui;
  assert.ok($('status').hidden);
  update(receipt);
  const pending = Promise.withResolvers();
  ui.setResponse(pending.promise);
  $('clear-status').click();
  update({ phase: 'running', found: 4 });
  pending.resolve({ ok: true });
  await until(() => !$('language').disabled, 'Dismiss command did not finish');
  assert.equal($('status').hidden, false);
  assert.equal($('status').dataset.phase, 'running');
  assert.equal($('stop').hidden, false);
});

test('the list probe and real progress advance the guide and expose the queue without a second import', async t => {
  setGlobals(t, { placesVaultMaps: { watchPanel: () => 'list' } });
  const { $, update, requests, receive } = await popup(t, { scripting: { executeScript: async request => [{ result: request.func?.() }] } });
  assert.equal($('step-list').dataset.state, 'done');
  assert.equal($('step-capture').getAttribute('aria-current'), 'step');
  assert.equal($('capture-all').hidden, false);
  assert.equal($('extra-types'), null);
  assert.equal($('capture').disabled, false);
  assert.equal($('capture-all').disabled, true);
  $('capture-all').click();
  assert.equal(requests.length, 1);
  const event = state => receive({ type: 'maps-panel', state }, { tab: { id: 5 } });
  receive({ type: 'other' }, {});
  receive({ type: 'maps-panel', state: 'lists' }, { tab: { id: 8 } });
  assert.equal($('capture-all').disabled, true);
  event('none');
  assert.ok($('capture').disabled && $('capture-all').disabled);
  event('duplicate');
  assert.ok($('capture').disabled && $('capture-all').disabled);
  assert.match($('batch-guide').textContent, /Aynı adlı/);
  event('lists');
  assert.ok($('capture').disabled && !$('capture-all').disabled);
  assert.equal($('capture-all').className, 'primary');
  $('capture-all').click();
  assert.deepEqual(requests.at(-1), { type: 'start-capture-all', tabId: 5 });
  assert.equal(requests.at(-1).type, 'start-capture-all');
  const batch = { total: 3, completed: 1, added: 9 };
  update({ phase: 'running', batch, stage: 'lists', name: 'Tea' });
  assert.equal($('capture-all').hidden, true);
  assert.match($('status-detail').textContent, /listeler açılıyor/);
  assert.match($('batch-progress').textContent, /1 \/ 3.*9 yeni yer/);
  assert.match($('stop-question').textContent, /Önceki listeler/);
  update({ phase: 'running', stage: 'reading', name: 'Tea', found: 3, batch });
  assert.equal($('steps').hidden, false);
  assert.equal($('step-capture').dataset.state, 'done');
  update({ phase: 'done', name: 'Tea', found: 3, batch: { ...batch, skipped: ['Travel'] }, typesFromCards: 2 });
  assert.match($('skipped-lists').textContent, /Travel/);
  assert.match($('status-summary').textContent, /Kartlardan okunan yer türleri2/);
  assert.equal($('step-capture').dataset.state, 'done');
  update({ phase: 'paused', canResume: true });
  assert.equal($('capture-all').hidden, true);
  assert.equal($('batch-progress').hidden, true);
});

test('probe failure prevents an invalid action and explains recovery', async t => {
  const { $ } = await popup(t, { scripting: { executeScript: async () => { throw Error('loading'); } } });
  assert.equal($('step-list').dataset.state, 'current');
  assert.ok($('capture').disabled && $('capture-all').disabled);
  assert.match($('guide').textContent, /yenileyip/);
});

test('reopening the popup while importing does not inject a second reader', async t => {
  let injected = false;
  const { $ } = await popup(t, { status: { phase: 'running', name: 'Tea', stage: 'loading', found: 5 },
    scripting: { executeScript: async () => { injected = true; } } });
  assert.equal(injected, false);
  assert.equal($('step-capture').dataset.state, 'done');
  assert.equal($('stop').hidden, false);
});
