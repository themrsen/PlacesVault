import { captureKey, isMapsPage } from './context.mjs';
import { placeGapFields } from '../src/places.mjs';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('tr');
let tab;
let captureStatus;
let sending = false;
let actionError = '';
let confirmingDiscard = false;
let choosingStop = false;
const amount = value => number.format(value);

function showReceipt(receipt) {
  const { found, expected, added, merged, duplicates, pending, unseen, rejected, suggested, forgotten } = receipt;
  const rows = [['Listeden okunan', expected === null || expected === undefined ? amount(found) : `${amount(found)} / ${amount(expected)}`]];
  if (!rejected) rows.push(['Yerlerim’e eklenen', amount(added ?? 0)]);
  if (!rejected && merged) rows.push(['Zaten arşivde olan', amount(merged)]);
  if (expected > found) rows.push(['Henüz okunamayan', amount(expected - found)]);
  if (duplicates) rows.push(['Atlanan tekrar satırları', amount(duplicates)]);
  if (suggested) rows.push(['Kategorisi önerilebilecek', amount(suggested)]);
  if (pending) rows.push(['Eşleşmesi belirsiz olan', amount(pending)]);
  if (forgotten) rows.push(['Daha önce sildiğin için eklenmeyen', amount(forgotten)]);
  if (unseen) rows.push(['Bu okumada görünmeyen eski kayıt', amount(unseen)]);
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
    `Eksik bilgi: ${amount(coverage.incomplete)} yer` : 'Tüm yerlerin bilgileri tam';
  const rows = Object.entries(placeGapFields).flatMap(([key, { label }]) => {
    if (!coverage.missing[key]) return [];
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = `${amount(coverage.missing[key])} yerde yok`;
    row.append(term, value);
    return [row];
  });
  $('status-coverage-summary').replaceChildren(...rows);
  $('status-coverage-detail').textContent = coverage.incomplete ? 'Yerlerim sayfasındaki Arşiv sağlığı düğmesi bu yerleri listeler.' : '';
}

function render() {
  const maps = isMapsPage(tab?.url);
  const active = captureStatus?.phase === 'running';
  const canResume = !active && captureStatus?.canResume;
  const finishing = active && captureStatus.finishing;
  const pausing = active && captureStatus.pausing;
  $('capture').hidden = !maps || active || canResume;
  $('capture').disabled = sending || active || !maps;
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
  $('finish').textContent = captureStatus?.stage === 'details' ? 'Konum okumayı atla, kaydet' :
    captureStatus?.found ? `Okunan ${amount(captureStatus.found)} yeri kaydet` : 'Okunanları kaydet';
  $('pause').hidden = !captureStatus?.canPause;
  $('pause').disabled = sending;
  $('archive').hidden = active;
  $('history').hidden = active;
  const settled = ['done', 'partial'].includes(captureStatus?.phase);
  // After a capture the archive is the natural next step; another capture stays one click away.
  $('archive').className = settled ? 'primary' : 'secondary';
  $('capture').className = settled ? 'secondary' : 'primary';
  $('capture').textContent = settled ? 'Başka liste aktar' : 'Listeyi aktar';
  $('guide').hidden = !actionError && (active || settled || captureStatus?.phase === 'paused');
  $('guide').textContent = actionError || (canResume ? 'Devam etmek için Haritalar’da aynı listeyi aç.' :
    maps ? 'Kaydedilenler’den bir listeyi açıp Listeyi aktar’a tıkla.' :
    'Başlamak için Haritalar’ı aç ve Kaydedilenler’den bir liste seç.');
  const status = $('status');
  status.hidden = !captureStatus;
  if (!captureStatus) return;

  const { phase, found, expected, name, message, rejected, waiting, stage, detailAttempted, detailTotal, keyless } = captureStatus;
  const progress = $('progress');
  const hasReceipt = phase === 'done' || phase === 'partial';
  status.dataset.phase = phase;
  // A finished list whose locations could not be read is still a problem worth the warning color.
  status.dataset.attention = String(hasReceipt && Boolean(captureStatus.attention));
  progress.hidden = !active;
  $('status-summary').hidden = !hasReceipt;
  showCoverage(hasReceipt && !rejected ? captureStatus.coverage : null);
  const determinate = stage === 'details' && detailTotal > 0;
  if (active && determinate) {
    progress.max = detailTotal;
    progress.value = detailAttempted || 0;
  } else {
    progress.removeAttribute('value');
  }
  const count = expected ? `${amount(found || 0)} / ${amount(expected)} yer okundu` : `${amount(found || 0)} yer okundu`;
  if (active) {
    $('status-title').textContent = name || 'Liste hazırlanıyor…';
    const activity = finishing ? 'Okunan yerler arşive kaydediliyor.' :
      pausing ? 'Taslak bu cihaza kaydediliyor.' :
      captureStatus.resuming ? 'Kaldığın yer bulunuyor.' :
      stage === 'locations' ? `${amount(found || 0)} yer okundu. Konumlar ve harita bağlantıları alınıyor.` :
      stage === 'details' ? `${amount(found || 0)} yer okundu. ${keyless ? 'Google bu listenin konumlarını toplu vermiyor; yerler' : 'Kalan yerler'} ` +
        `tek tek açılıyor: ${amount(detailAttempted || 0)} / ${amount(detailTotal || 0)}.` :
      stage === 'reading' ? `Liste kontrol ediliyor: ${amount(found || 0)} yer.` :
      waiting ? 'Google Haritalar kalan yerleri yüklüyor.' :
      captureStatus.restarted ? 'Liste baştan okunuyor.' : `${count}. Sekmeyi açık tut.`;
    $('status-detail').textContent = activity;
  } else if (phase === 'paused') {
    $('status-title').textContent = name || 'Aktarma duraklatıldı';
    $('status-detail').textContent = `${count}. ${message || 'Taslak bu cihazda saklanıyor.'}`;
  } else if (hasReceipt) {
    $('status-title').textContent = rejected ? 'Sayı uyuşmadı' : name || (phase === 'done' ? 'Liste okundu' : 'Kısmi aktarma');
    showReceipt(captureStatus);
    $('status-detail').textContent = message || '';
  } else {
    $('status-title').textContent = phase === 'cancelled' ? 'Aktarma durduruldu' : 'Aktarma tamamlanamadı';
    $('status-detail').textContent = message || '';
  }
}

async function send(type) {
  if (sending) return;
  sending = true;
  actionError = '';
  render();
  try {
    const result = await chrome.runtime.sendMessage({ type, tabId: tab?.id });
    if (!result?.ok) throw new Error(result?.message || 'İşlem tamamlanamadı. Yeniden dene.');
    if (type === 'open-archive' || type === 'open-history') window.close();
  } catch (error) {
    actionError = error.message;
  } finally {
    sending = false;
    render();
  }
}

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
  [$('finish'), $('cancel')].find(button => !button.disabled).focus();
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
$('history').addEventListener('click', () => void send('open-history'));
chrome.storage.session.onChanged.addListener(changes => {
  if (!changes[captureKey]) return;
  actionError = '';
  captureStatus = changes[captureKey].newValue;
  if (captureStatus?.phase !== 'running') choosingStop = false;
  render();
});

async function startPopup() {
  try {
    const [tabs, response] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      chrome.runtime.sendMessage({ type: 'capture-status' }),
    ]);
    [tab] = tabs;
    captureStatus ||= response?.status;
  } catch {
    captureStatus = { phase: 'error', message: 'Eklentiyi kapatıp tekrar aç.' };
  }
  render();
}

void startPopup();
