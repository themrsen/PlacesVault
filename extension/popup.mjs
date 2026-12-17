import { msg, uiLocale, mountLanguage } from '../src/i18n.mjs';
import { captureKey, isMapsPage } from './context.mjs';
import { placeGapFields } from '../src/places.mjs';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat(uiLocale);
let tab;
let panel = 'none';
let captureStatus;
let statusChanged = false;
let sending = false;
let actionError = '';
let confirmingDiscard = false;
let choosingStop = false;
const amount = value => number.format(value);
const settledPhases = ['done', 'partial', 'cancelled', 'error'];
// A short state label beside the list name, so the card says how the capture went before its numbers do.
const phaseBadges = { paused: msg('Duraklatıldı'), done: msg('Tamamlandı'), partial: msg('Kısmi'), cancelled: msg('Durduruldu'), error: msg('Tamamlanamadı') };

function showReceipt(receipt) {
  const { found, expected, added, merged, duplicates, pending, unseen, closed, rejected, suggested, forgotten, repeat } = receipt;
  const rows = [[msg('Listeden okunan'), expected === null || expected === undefined ? amount(found) : `${amount(found)} / ${amount(expected)}`]];
  if (!rejected) rows.push([msg('Arşive eklenen'), amount(added ?? 0)]);
  if (!rejected && merged) rows.push([msg('Zaten arşivde olan'), amount(merged)]);
  if (expected > found) rows.push([msg('Henüz okunamayan'), amount(expected - found)]);
  if (duplicates) rows.push([msg('Atlanan tekrar satırları'), amount(duplicates)]);
  if (!rejected && receipt.typesFromCards) rows.push([msg('Kartlardan okunan yer türleri'), amount(receipt.typesFromCards)]);
  if (suggested) rows.push([msg('Kategorisi önerilebilecek'), amount(suggested)]);
  if (pending) rows.push([msg('Eşleşmesi belirsiz olan'), amount(pending)]);
  if (forgotten) rows.push([msg('Daha önce sildiğin için eklenmeyen'), amount(forgotten)]);
  if (unseen) rows.push([msg('Listede artık görünmeyen'), amount(unseen)]);
  if (closed) rows.push([msg('Haritalar’da kapanmış'), amount(closed)]);
  $('status-summary').replaceChildren(...rows.map(([label, count]) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = count;
    row.append(term, value);
    return row;
  }));
}

function showCoverage(coverage) {
  const details = $('status-coverage');
  details.hidden = !coverage;
  if (!coverage) {
    details.open = false;
    return;
  }
  $('status-coverage-title').textContent = coverage.incomplete ?
    msg`Eksik bilgi: ${amount(coverage.incomplete)} yer` : msg('Tüm yerlerin bilgileri tam');
  const rows = Object.entries(placeGapFields).flatMap(([key, { label }]) => {
    if (!coverage.missing[key]) return [];
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = msg`${amount(coverage.missing[key])} yerde yok`;
    row.append(term, value);
    return [row];
  });
  $('status-coverage-summary').replaceChildren(...rows);
  $('status-coverage-detail').textContent = coverage.incomplete ? msg('Arşivin kenar çubuğundaki Arşiv sağlığı bu yerleri listeler.') : '';
}

function renderSteps(maps) {
  const phase = captureStatus?.phase;
  const reading = phase === 'running' && captureStatus.stage !== 'lists' && Boolean(captureStatus.name);
  const started = reading || phase === 'done' || phase === 'partial' || phase === 'paused';
  const next = started ? 3 : !maps ? 0 : panel === 'none' ? 1 : 2;
  $('step-capture').lastElementChild.textContent = panel === 'list' ? msg('Listeyi aktar’a tıkla') :
    panel === 'duplicate' ? msg('Aktaracağın listeyi aç') : msg('Bir liste aç veya tümünü aktar');
  $('steps').hidden = Boolean(captureStatus) && !started;
  $('steps').classList.toggle('compact', started);
  for (const [index, id] of ['step-open', 'step-list', 'step-capture'].entries()) {
    const step = $(id);
    if (index <= next) step.dataset.state = index === next ? 'current' : 'done';
    else delete step.dataset.state;
    if (index === next) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    const label = step.lastElementChild.textContent;
    step.dataset.short = [msg('Harita'), msg('Liste'), msg('Başlatıldı')][index];
    step.setAttribute('aria-label', index < next ? msg`Tamamlandı: ${label}` : label);
  }
}

function render() {
  const maps = isMapsPage(tab?.url);
  document.body.dataset.context = maps ? 'maps' : 'other';
  renderSteps(maps);
  const active = captureStatus?.phase === 'running';
  const canResume = !active && captureStatus?.canResume;
  const finishing = active && captureStatus.finishing;
  const pausing = active && captureStatus.pausing;
  $('capture').hidden = !maps || active || canResume;
  $('capture').disabled = sending || active || !maps || panel !== 'list';
  $('capture-all').hidden = $('capture').hidden;
  $('capture-all').disabled = sending || active || !maps || panel !== 'lists';
  $('batch-guide').hidden = $('capture').hidden || (panel === 'none' && !captureStatus);
  $('batch-guide').textContent = panel === 'list' ? msg('Tümünü aktarmak için Haritalar’da Listeler’e dön.') :
    panel === 'duplicate' ? msg('Aynı adlı listeleri tek tek aktar.') :
    panel === 'lists' ? msg('Tek liste aktarmak için Haritalar’da o listeyi aç.') : msg('Kaydedilenler → Listeler’i aç');
  $('stop-question').textContent = captureStatus?.batch
    ? msg('Sıra duracak. Önceki listeler arşivde kalır. Açık liste ne olsun?')
    : msg('Aktarma sürüyor. Nasıl durduralım?');
  $('resume').hidden = !maps || !canResume;
  $('resume').disabled = sending;
  $('discard').hidden = !canResume || confirmingDiscard;
  $('discard').disabled = sending;
  $('discard-confirm').hidden = !canResume || !confirmingDiscard;
  $('discard-accept').disabled = sending;
  $('open-maps').hidden = maps || active;
  // One stop button keeps a running capture calm; its three outcomes appear only when asked for.
  const stopping = active && !finishing && !pausing;
  $('stop').hidden = !active || (stopping && choosingStop);
  $('stop').disabled = sending || !stopping;
  $('stop-choices').hidden = !stopping || !choosingStop;
  $('cancel').disabled = sending;
  $('finish').disabled = sending || captureStatus?.resuming || !captureStatus?.found;
  $('finish').textContent = captureStatus?.stage === 'details' ? msg('Ayrıntıları atla, kaydet') :
    captureStatus?.found ? msg`Okunan ${amount(captureStatus.found)} yeri kaydet` : msg('Okunanları kaydet');
  $('pause').hidden = !captureStatus?.canPause;
  $('pause').disabled = sending;
  $('archive').hidden = active;
  $('history').hidden = active;
  $('language').disabled = $('archive').disabled = $('history').disabled = $('clear-status').disabled = sending;
  const settled = ['done', 'partial'].includes(captureStatus?.phase) && !captureStatus.rejected;
  // After a capture the archive is the natural next step; another capture stays one click away.
  // Only one button is filled at a time, so the next step is never in doubt.
  $('archive').className = settled ? 'primary' : 'secondary';
  $('capture').className = !settled && panel === 'list' ? 'primary' : 'secondary';
  $('capture-all').className = !settled && panel === 'lists' ? 'primary' : 'secondary';
  $('open-maps').className = settled ? 'secondary' : 'primary';
  $('capture').textContent = captureStatus?.rejected ? msg('Yeniden dene') :
    msg('Listeyi aktar');

  const guide = actionError || (canResume && !maps ? msg('Devam etmek için Haritalar’da aynı listeyi aç.') : '');
  $('guide').textContent = guide;
  $('guide').hidden = !guide;
  $('guide').classList.toggle('is-error', Boolean(actionError));
  const status = $('status');
  status.hidden = !captureStatus;
  if (!captureStatus) return;

  const message = captureStatus.notes?.map(note => msg(note)).join(' ') || msg(captureStatus.message || '');
  const { phase, found, expected, name, rejected, waiting, stage, detailAttempted, detailTotal, keyless } = captureStatus;
  const { batch } = captureStatus;
  $('skipped-lists').hidden = !batch?.skipped;
  if (batch?.skipped) $('skipped-lists').textContent = msg`Aktarılamayan listeleri tek tek aktar: ${batch.skipped.join(', ')}`;
  $('batch-progress').hidden = !batch;
  if (batch) {
    $('batch-progress').textContent = msg`${amount(batch.completed)} / ${amount(batch.total)} liste tamamlandı. Toplam ${amount(batch.added)} yeni yer.`;
  }
  const progress = $('progress');
  const hasReceipt = phase === 'done' || phase === 'partial';
  status.dataset.phase = phase;
  // A finished list whose locations could not be read is still a problem worth the warning color.
  status.dataset.attention = String(hasReceipt && Boolean(captureStatus.attention));
  progress.hidden = !active;
  $('status-hint').hidden = !active || finishing || pausing;
  // A finished result can be put away; a draft that can still continue stays until it is resumed or deleted.
  $('clear-status').hidden = !settledPhases.includes(phase) || Boolean(captureStatus.canResume);
  const badge = active ? (finishing ? msg('Kaydediliyor') : pausing ? msg('Duraklatılıyor') : msg('Aktarılıyor')) : phaseBadges[phase];
  $('status-badge').textContent = badge;
  $('status-badge').hidden = !name || !badge || Boolean(rejected);
  $('status-summary').hidden = !hasReceipt;
  showCoverage(hasReceipt && !rejected ? captureStatus.coverage : null);
  const determinate = stage === 'details' && detailTotal > 0;
  if (active && determinate) {
    progress.max = detailTotal;
    progress.value = detailAttempted || 0;
  } else {
    progress.removeAttribute('value');
  }
  const count = expected ? msg`${amount(found || 0)} / ${amount(expected)} yer okundu` : msg`${amount(found || 0)} yer okundu`;
  if (active) {
    $('status-title').textContent = name || msg('Liste hazırlanıyor…');
    const activity = finishing ? msg('Okunan yerler arşive kaydediliyor.') :
      pausing ? msg('Taslak bu cihaza kaydediliyor.') :
      captureStatus.resuming ? msg('Kaldığın yer bulunuyor.') :
      stage === 'lists' ? msg('Kaydedilen listeler açılıyor. Bu sekmede başka bir işlem yapma.') :
      stage === 'locations' ? msg`${amount(found || 0)} yer okundu. Konumlar ve harita bağlantıları alınıyor.` :
      stage === 'details' ? msg`${amount(found || 0)} yer okundu. ${keyless ? msg('Google bu listenin konumlarını toplu vermiyor; yerler') : msg('Eksik konumlar için yerler')} ` +
        msg`tek tek açılıyor: ${amount(detailAttempted || 0)} / ${amount(detailTotal || 0)}.` :
      stage === 'reading' ? msg`Liste kontrol ediliyor: ${amount(found || 0)} yer.` :
      waiting ? msg('Google Haritalar kalan yerleri yüklüyor.') :
      captureStatus.restarted ? msg('Liste baştan okunuyor.') : msg`${count}. Sekmeyi açık tut.`;
    $('status-detail').textContent = activity;
  } else if (phase === 'paused') {
    $('status-title').textContent = name || msg('Aktarma duraklatıldı');
    $('status-detail').textContent = `${count}. ${message || msg('Taslak bu cihazda saklanıyor.')}`;
  } else if (hasReceipt) {
    $('status-title').textContent = rejected ? msg('Sayı uyuşmadı') : name || (phase === 'done' ? msg('Liste okundu') : msg('Kısmi aktarma'));
    showReceipt(captureStatus);
    $('status-detail').textContent = message || '';
  } else {
    $('status-title').textContent = name || (phase === 'cancelled' ? msg('Aktarma durduruldu') : msg('Aktarma tamamlanamadı'));
    $('status-detail').textContent = message || '';
  }
}

async function send(type) {
  if (sending) return;
  const previous = captureStatus;
  sending = true;
  actionError = '';
  render();
  try {
    const request = { type, tabId: tab?.id };
    const result = await chrome.runtime.sendMessage(request);
    if (!result?.ok) throw new Error(result?.message || msg('İşlem tamamlanamadı. Yeniden dene.'));
    if (type === 'open-archive' || type === 'open-history') window.close();
    if (type === 'clear-status' && captureStatus === previous) captureStatus = undefined;
  } catch (error) {
    actionError = msg(error.message);
  } finally {
    sending = false;
    render();
  }
}

$('capture-all').addEventListener('click', () => void send('start-capture-all'));
$('capture').addEventListener('click', () => void send('start-capture'));
$('resume').addEventListener('click', () => void send('resume-capture'));
// Native confirm boxes can close an extension popup, so the question is asked inline.
$('discard').addEventListener('click', () => {
  confirmingDiscard = true;
  render();
  $('discard-keep').focus();
});
$('discard-keep').addEventListener('click', () => {
  confirmingDiscard = false;
  render();
  $('discard').focus();
});
$('discard-accept').addEventListener('click', () => {
  confirmingDiscard = false;
  void send('discard-checkpoint');
});
$('stop').addEventListener('click', () => {
  choosingStop = true;
  render();
  [$('finish'), $('stop-keep')].find(button => !button.disabled).focus();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!$('stop-choices').hidden) $('stop-keep').click();
  else if (!$('discard-confirm').hidden) $('discard-keep').click();
  else return;
  event.preventDefault();
});
$('stop-keep').addEventListener('click', () => {
  choosingStop = false;
  render();
  $('stop').focus();
});
for (const [id, type] of [['finish', 'finish-capture'], ['pause', 'pause-capture'], ['cancel', 'cancel-capture']]) {
  $(id).addEventListener('click', () => {
    choosingStop = false;
    void send(type);
  });
}
$('archive').addEventListener('click', () => void send('open-archive'));
$('clear-status').addEventListener('click', async () => {
  await send('clear-status');
  [$('capture'), $('capture-all'), $('open-maps'), $('archive')].find(button => !button.hidden && !button.disabled)?.focus();
});
$('history').addEventListener('click', () => void send('open-history'));
chrome.runtime.onMessage?.addListener((message, sender) => {
  if (message.type !== 'maps-panel' || !tab || sender.tab?.id !== tab.id) return;
  panel = message.state;
  render();
});

chrome.storage.session.onChanged.addListener(changes => {
  if (!changes[captureKey]) return;
  actionError = '';
  statusChanged = true;
  const wasRunning = captureStatus?.phase === 'running';
  captureStatus = changes[captureKey].newValue;
  if (wasRunning && captureStatus?.phase !== 'running' && panel === 'none') void probe();
  if (captureStatus?.phase !== 'running' || captureStatus.pausing || captureStatus.finishing) choosingStop = false;
  if (!captureStatus?.canResume) confirmingDiscard = false;
  render();
});

async function probe() {
  if (!isMapsPage(tab?.url) || !chrome.scripting) return;
  panel = 'none';
  try {
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ['extension/maps-capture.js'] });
    const [{ result }] = await chrome.scripting.executeScript({ target, func: () => globalThis.placesVaultMaps.watchPanel() });
    panel = result;
  } catch {
    actionError = msg('Haritalar’ı yenileyip eklentiyi tekrar aç.');
  }
  render();
}

async function startPopup() {
  try {
    const [tabs, response] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      chrome.runtime.sendMessage({ type: 'capture-status' }),
    ]);
    [tab] = tabs;
    if (!statusChanged) captureStatus = response?.status;
    if (captureStatus?.phase !== 'running') await probe();
  } catch {
    captureStatus = { phase: 'error', message: msg('Eklentiyi kapatıp tekrar aç.') };
  }
  render();
}

mountLanguage(document, () => !sending, error => { actionError = error; render(); });
void startPopup();
