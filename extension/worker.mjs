import { fold, makePlace } from '../src/places.mjs';
import { sourceSubtype } from '../src/subtypes.mjs';
import { categoryPlan, guessCount, planCount, sourceCategoryRule } from '../src/categorize.mjs';
import { historyHash, mergeImportHistory, recordImport } from '../src/history.mjs';
import { openVault, vaultChanges } from '../src/storage.mjs';
import { planCapturedPlaces } from '../src/takeout.mjs';
import { quickAddFields, quickAddHash, quickAddPrefix } from '../src/quick-add.mjs';
import { archivePath, captureKey, checkpointKey, isMapsPage } from './context.mjs';

const popupUrl = chrome.runtime.getURL('extension/popup.html');
const archiveUrl = chrome.runtime.getURL(archivePath);
let running;
let discardingCheckpoint = false;
let lastStatusWrite = Promise.resolve();
const pause = time => new Promise(resolve => setTimeout(resolve, time));
const checkpointInterval = 4000;
const quickAddLifetime = 30 * 60 * 1000;
const selectionMenu = 'placesvault-add-selection';
const linkMenu = 'placesvault-add-link';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) return;
    chrome.contextMenus.create({ id: selectionMenu, title: chrome.i18n.getMessage('fromSelection'), contexts: ['selection'] },
      () => { void chrome.runtime.lastError; });
    chrome.contextMenus.create({
      id: linkMenu, title: chrome.i18n.getMessage('fromLink'), contexts: ['link'],
      targetUrlPatterns: ['https://*.google.com/maps*', 'https://*.google.es/maps*', 'https://*.google.com.tr/maps*',
        'https://*.google.co.uk/maps*', 'https://maps.google.com/*', 'https://maps.app.goo.gl/*', 'https://goo.gl/maps/*'],
    }, () => { void chrome.runtime.lastError; });
  });
});

async function openQuickAdd(fields) {
  const id = crypto.randomUUID();
  const key = `${quickAddPrefix}${id}`;
  const now = Date.now();
  const values = await chrome.storage.session.get(null);
  const expired = Object.entries(values).filter(([name, value]) =>
    name.startsWith(quickAddPrefix) && (!Number.isFinite(value?.expires) || value.expires <= now)).map(([name]) => name);
  if (expired.length) await chrome.storage.session.remove(expired);
  await chrome.storage.session.set({ [key]: { ...fields, expires: now + quickAddLifetime } });
  try {
    await chrome.tabs.create({ url: `${archiveUrl}${quickAddHash}${id}` });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
}

chrome.contextMenus.onClicked.addListener(info => {
  if (![selectionMenu, linkMenu].includes(info.menuItemId)) return;
  const fields = info.menuItemId === selectionMenu ? quickAddFields(info.selectionText) : quickAddFields('', info.linkUrl);
  if (fields) void openQuickAdd(fields).catch(() => {});
});

const pageErrors = {
  'list-not-open': 'Google Haritalar’da Kaydedilenler’den bir listeyi açıp tekrar dene.',
  'list-not-readable': 'Liste hâlâ yükleniyor olabilir. Yerlerin ekranda göründüğünde tekrar dene.',
  'list-changed': 'Aktarma sırasında liste değişti. Listeyi açık tutup tekrar dene.',
  'resume-other-list': 'Taslağın ait olduğu Google Haritalar listesini açıp tekrar dene.',
};

void chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

// A finished result stays in the popup for half an hour, then the popup starts fresh for the next list.
const receiptLifetime = 30 * 60 * 1000;
const settledPhases = new Set(['done', 'partial', 'cancelled', 'error']);

function publish(job, updates) {
  job.status = { ...job.status, ...updates };
  if (settledPhases.has(job.status.phase)) job.status.settledAt ??= Date.now();
  const snapshot = job.status;
  lastStatusWrite = lastStatusWrite.catch(() => {}).then(() => chrome.storage.session.set({ [captureKey]: snapshot }));
  return lastStatusWrite;
}

async function openArchive(showHistory = false) {
  const destination = showHistory ? `${archiveUrl}${historyHash}` : archiveUrl;
  const ownTabs = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
  const existing = ownTabs.find(context => context.tabId >= 0 && context.documentUrl?.split('#')[0] === archiveUrl);
  if (!existing) {
    await chrome.tabs.create({ url: destination });
    return { ok: true };
  }
  const changeView = showHistory || existing.documentUrl.endsWith(historyHash);
  const update = changeView ? { active: true, url: destination } : { active: true };
  try {
    await chrome.tabs.update(existing.tabId, update);
  } catch {
    await chrome.tabs.create({ url: destination });
    return { ok: true };
  }
  if (existing.windowId >= 0) await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
  return { ok: true };
}

async function loadCheckpoint() {
  const saved = (await chrome.storage.local.get(checkpointKey))[checkpointKey];
  return saved?.listId && Array.isArray(saved.records) && saved.records.length ? saved : null;
}

function pausedStatus(checkpoint, message = 'Taslak bu cihazda saklanıyor. Aynı listeyi açıp devam edebilirsin.') {
  return { phase: 'paused', canResume: true, name: checkpoint.name, found: checkpoint.records.length,
    expected: checkpoint.expected, message };
}

async function rememberCheckpoint(job, checkpoint) {
  if (!checkpoint?.listId || !checkpoint.records?.length || job.cancelled) return;
  if (checkpoint.expected !== null && checkpoint.records.length > checkpoint.expected) return;
  const previous = job.checkpoint;
  if (previous?.listId === checkpoint.listId && previous.expected === checkpoint.expected &&
    previous.documentId === checkpoint.documentId && previous.stage === checkpoint.stage &&
    previous.records.length > checkpoint.records.length) return;
  await chrome.storage.local.set({ [checkpointKey]: checkpoint });
  job.checkpoint = checkpoint;
}

async function clearCheckpoint(job) {
  if (!job.checkpoint) return;
  await chrome.storage.local.remove(checkpointKey);
  job.checkpoint = null;
}

async function getStatus() {
  if (running) return { status: running.status };
  const [values, checkpoint] = await Promise.all([chrome.storage.session.get(captureKey), loadCheckpoint()]);
  if (running) return { status: running.status };
  const saved = values[captureKey];
  if (checkpoint && saved?.canResume && ['partial', 'done'].includes(saved.phase)) return { status: saved };
  if (checkpoint) return { status: pausedStatus(checkpoint, saved?.phase === 'paused' ? saved.message : undefined) };
  if (saved?.phase === 'running') {
    return { status: { phase: 'error', message: 'Aktarma kesildi. Listeyi açık tutup tekrar dene.' } };
  }
  if (settledPhases.has(saved?.phase) && Date.now() - saved.settledAt > receiptLifetime) {
    await chrome.storage.session.remove(captureKey);
    return { status: undefined };
  }
  return { status: saved?.canResume ? { ...saved, canResume: false } : saved };
}

// The popup's close button puts a finished result away, so the next list starts from a clean popup.
async function clearStatus() {
  if (running?.status.phase === 'running') throw new Error('Aktarma sürerken sonuç kapatılamaz.');
  await chrome.storage.session.remove(captureKey);
  return { ok: true };
}

function normalizeCapture(result) {
  const repetitions = new Map();
  const list = result.name.trim();
  return result.rows.map(row => {
    const name = fold(row.name);
    const ordinal = (repetitions.get(name) || 0) + 1;
    repetitions.set(name, ordinal);
    const sourceCategory = row.sourceCategory || (sourceCategoryRule(row.categoryCandidate) || sourceSubtype(row.categoryCandidate) ? row.categoryCandidate : '');
    return makePlace({
      ...row, sourceCategory, categoryLabelSource: row.categoryLabelSource || (sourceCategory ? 'list' : ''),
      lists: [list],
      sourceNotes: [{ list, text: row.note }],
      note: '',
      identities: [...(row.identities || []), `maps-row:${result.key}|${name}|${ordinal}`],
    });
  }).filter(Boolean);
}

// Said after the receipt, so the person knows why locations are missing and that the places were still saved.
const detailNotes = {
  failed: 'Üç yer üst üste açılamadığı için bazı ayrıntılar eksik kaldı. Yerler yine de kaydedildi.',
  'list-closed': 'Liste kapandığı için ayrıntılar okunamadı. Yerler yine de kaydedildi.',
  stopped: 'Ayrıntıları okuma yarıda bırakıldı. Yerler yine de kaydedildi.',
};

async function saveCapture(job, result) {
  const places = normalizeCapture(result);
  if (!places.length && result.expected !== 0) throw new Error('Bu listeden okunabilen yer bulunamadı.');
  job.saving = true;
  await publish(job, { finishing: true });
  const store = await openVault();
  let receipt;
  const expected = result.expected ?? null;
  try {
    if (!store.persistent) throw new Error('Yerel arşiv açılamadı. Chrome’u yeniden açıp tekrar dene.');
    await store.update(vault => {
      // A list read before gets its changes since then pointed out: new places, ones gone from it, ones now closed.
      const repeat = Boolean(result.listId) && mergeImportHistory(vault.importHistory).some(entry => entry.source === 'maps' && entry.sourceKey === result.listId);
      const plan = planCapturedPlaces(vault, places);
      const found = places.length - plan.duplicates;
      const rejected = expected !== null && found > expected;
      const partial = result.limited || (expected !== null && found !== expected);
      const unseenIds = [];
      if (!partial && !plan.pending && expected === found && result.listId) {
        const prefix = `maps-row:${result.listId}|`;
        for (const place of vault.places) {
          if (!plan.observed.has(place.id) && place.identities.some(key => key.startsWith(prefix))) unseenIds.push(place.id);
        }
      }
      const added = rejected ? 0 : plan.summary.added;
      const matched = rejected ? 0 : plan.matched;
      const pending = rejected ? 0 : plan.pending;
      const forgottenIds = rejected ? [] : plan.forgotten;
      receipt = { found, added, merged: matched, pending, rejected, duplicates: plan.duplicates,
        forgotten: forgottenIds.length,
        typesFromCards: rejected ? 0 : places.filter(place => place.categoryLabelSource === 'details' && place.sourceCategory).length,
        unseen: unseenIds.length, detailsRead: rejected ? 0 : result.detailsRead || 0,
        phase: rejected || partial || pending ? 'partial' : 'done' };
      const saved = recordImport(vault, rejected ? vault : plan.vault, {
        id: job.id, source: 'maps', title: result.name, sourceKey: result.listId,
        expected, initialExpected: result.initialExpected, read: found, limited: partial, rejected, unseenIds,
        added, matched, duplicateRows: plan.duplicates, pending, observed: plan.observed, forgottenIds,
      });
      const entry = saved.importHistory.find(item => item.id === job.id);
      receipt.coverage = entry?.coverage ?? null;
      receipt.closed = entry?.closedIds?.length ?? 0;
      receipt.repeat = repeat && !rejected;
      // The archive proposes categories in a preview; the capture itself never writes one.
      const proposals = categoryPlan(saved, plan.observed);
      receipt.suggested = rejected ? 0 : planCount(proposals) + guessCount(proposals);
      return saved;
    });
  } finally {
    store.close?.();
  }
  try {
    const changes = new BroadcastChannel(vaultChanges);
    try { changes.postMessage('maps-capture'); } finally { changes.close(); }
  } catch { /* The archive write already completed. The popup still publishes the receipt. */ }
  if (result.checkpoint) {
    await rememberCheckpoint(job, result.checkpoint).catch(() => {});
  }
  const interrupted = Boolean(job.checkpoint && result.checkpoint && !receipt.rejected && receipt.phase === 'partial');
  let cleanupFailed = false;
  if (!interrupted) await clearCheckpoint(job).catch(() => { cleanupFailed = true; });
  const notes = [];
  if (receipt.rejected) notes.push('Doğrulamada liste toplamından fazla kayıt görüldü. Arşiv olduğu gibi duruyor. Haritalar sekmesini yenileyip tekrar aktar.');
  else if (receipt.found < expected) notes.push(interrupted ? 'Okunan yerler arşive eklendi. Kalan yerler için devam edebilirsin.' : 'Kalan yerler için aynı listeyi yeniden aktarabilirsin.');
  if (receipt.pending) notes.push('Kimliği belirsiz yerler kaydedilmedi. Google Takeout ile eşleşmeleri kontrol edebilirsin.');
  if (result.detailInterrupted && !receipt.rejected) notes.push(detailNotes[result.detailStop] || detailNotes.stopped);
  // Starred places has no list ID, so its locations come one place at a time; Takeout carries them all at once.
  if (!result.listId && receipt.detailsRead) notes.push('Bu listenin konumları yerler tek tek açılarak okundu. Yıldızlı yerleri Google Takeout’taki Maps (your places) dosyasıyla tek seferde alabilirsin.');
  if (receipt.repeat && !receipt.added && !receipt.unseen && !receipt.closed) notes.push('Son aktarmadan beri listede değişiklik yok.');
  if (receipt.unseen) notes.push('Listede artık görünmeyen yerler arşivinde duruyor; Aktarma geçmişi’nden inceleyebilirsin.');
  if (receipt.closed) notes.push('Haritalar’da kapanan yerleri Arşiv sağlığı listeler.');
  if (receipt.forgotten) notes.push('Daha önce sildiğin yerler eklenmedi. İstersen Aktarma geçmişi’nden geri getirebilirsin.');
  if (receipt.suggested) notes.push('Arşivin Kategorisiz sayfasındaki Kategorilere ayır düğmesiyle önerileri önizleyip uygulayabilirsin.');
  if (cleanupFailed) notes.push('Aktarma sonucu kaydedildi. Eski taslak kapatılamadı.');
  return {
    ...receipt, name: result.name, expected, canResume: Boolean(job.checkpoint), notes, message: notes.join(' '),
    attention: !receipt.rejected && ['failed', 'list-closed'].includes(result.detailStop),
  };
}

async function readInTab(job, target, name = '') {
  await chrome.scripting.executeScript({
    target, func: (id, draft, title) => globalThis.placesVaultMaps.start(id, draft, title), args: [job.id, job.checkpoint, name],
  });
  let checkpointAt = 0;
  while (!job.cancelled) {
    const [{ result: snapshot }] = await chrome.scripting.executeScript({
      target, func: (id, shouldSave) => globalThis.placesVaultMaps.status(id, shouldSave),
      args: [job.id, Date.now() >= checkpointAt],
    });
    if (snapshot?.result) return snapshot.result;
    if (!snapshot?.progress) throw new Error('Liste sekmesine erişilemedi.');
    if (snapshot.checkpoint) {
      checkpointAt = Date.now() + checkpointInterval;
      await rememberCheckpoint(job, snapshot.checkpoint).catch(() => {});
    }
    if (job.status.resuming || Object.entries(snapshot.progress).some(([field, value]) => job.status[field] !== value)) {
      await publish(job, { ...snapshot.progress, resuming: false });
    }
    await pause(750);
  }
  return { error: 'cancelled' };
}

async function readOne(job, target, name) {
  let result;
  try {
    result = await readInTab(job, target, name);
  } catch {
    throw new Error('Aktarma kesildi. Listeyi açık tutup tekrar dene.');
  }
  if (job.cancelled || result?.error === 'cancelled') {
    await clearCheckpoint(job);
    await publish(job, { phase: 'cancelled', message: 'Liste arşive eklenmedi.' });
  } else if (result?.paused) {
    await rememberCheckpoint(job, result.paused);
    if (!job.checkpoint) throw new Error('Taslak kaydedilemedi. Listeyi yeniden okuyabilirsin.');
    await publish(job, pausedStatus(job.checkpoint));
  } else if (name && result?.error === 'unstable-list') {
    await clearCheckpoint(job);
    return { skipped: true, name, added: 0 };
  } else if (result?.error) {
    throw new Error(pageErrors[result.error] || 'Liste okunamadı. Google Haritalar’ı yenileyip tekrar dene.');
  } else if (!result?.name || !Array.isArray(result.rows)) {
    throw new Error('Liste okunamadı. Google Haritalar’ı yenileyip tekrar dene.');
  } else {
    if (name && name !== result.name) throw new Error(pageErrors['list-changed']);
    return saveCapture(job, result);
  }
}

async function navigate(job, target, name) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target, func: (id, title) => globalThis.placesVaultMaps.savedLists(id, title), args: [job.id, name],
    });
    return result;
  } catch {
    return null;
  }
}

async function captureLists(job, target) {
  const names = await navigate(job, target, '');
  if (!job.cancelled && !names?.length) throw new Error('Listeler okunamadı. Kaydedilenler > Listeler bölümünü açıp tekrar dene. Aynı adlı listeleri tek tek aktar.');
  const batch = { total: names?.length || 0, completed: 0, added: 0 };
  for (let index = 0; index < batch.total; index++) {
    const name = names[index];
    job.id = crypto.randomUUID();
    job.saving = false;
    job.status = { phase: 'running' };
    await publish(job, { batch: { ...batch }, name, stage: 'lists', found: 0, expected: null });
    if (job.cancelled) break;
    const opened = await navigate(job, target, name);
    if (job.cancelled) break;
    if (!opened) throw new Error('Sıradaki liste açılamadı. Tamamlanan listeler kaydedildi. Bu listeyi açıp Listeyi aktar’a tıkla.');
    const result = await readOne(job, target, name);
    if (!result) return;
    if (result.skipped) (batch.skipped ||= []).push(name);
    if (result.phase === 'done') batch.completed++;
    batch.added += result.added;
    if ((!result.skipped && result.phase !== 'done') || result.canResume || job.stopAfterSave || index + 1 === batch.total) {
      if (result.skipped) await publish(job, { phase: 'error', batch, name, message: pageErrors['list-changed'] });
      else await publish(job, { ...result, batch });
      return;
    }
  }
  await publish(job, { phase: 'cancelled', message: 'Liste arşive eklenmedi.' });
}

async function capture(job) {
  try {
    const tab = await chrome.tabs.get(job.tabId);
    if (!isMapsPage(tab.url)) throw new Error('Google Haritalar’da listeyi açıp eklenti simgesine tekrar tıkla.');
    if (job.cancelled) {
      await publish(job, { phase: 'cancelled', message: 'Liste arşive eklenmedi.' });
      return;
    }
    const target = { tabId: job.tabId };
    try {
      await chrome.scripting.executeScript({ target, files: ['extension/maps-capture.js'] });
    } catch {
      throw new Error('Açık Google Haritalar sekmesine erişilemedi. Bu sekmedeyken eklentiyi tekrar aç.');
    }
    if (job.cancelled) {
      await publish(job, { phase: 'cancelled', message: 'Liste arşive eklenmedi.' });
      return;
    }
    if (job.all) await captureLists(job, target);
    else {
      const result = await readOne(job, target);
      if (result) await publish(job, result);
    }
  } catch (error) {
    await publish(job, job.checkpoint ? pausedStatus(job.checkpoint, error.message) : { phase: 'error', message: error.message });
  } finally {
    if (running === job) running = undefined;
  }
}

async function startCapture(tabId, resume = false, all = false) {
  if (!Number.isInteger(tabId)) throw new Error('Google Haritalar sekmesini açıp tekrar dene.');
  if (discardingCheckpoint || running?.status.phase === 'running') throw new Error('Yürüyen işlem tamamlanınca yeni listeye başlayabilirsin.');
  const job = { id: crypto.randomUUID(), tabId, all, cancelled: false, saving: false, status: { phase: 'running' } };
  running = job;
  try {
    if (all) job.status.stage = 'lists';
    job.checkpoint = await loadCheckpoint();
    if (job.checkpoint && !resume) throw new Error('Önce bekleyen taslağa devam et veya taslağı sil.');
    if (resume && !job.checkpoint) throw new Error('Devam edilecek bir taslak bulunamadı.');
    await publish(job, { phase: 'running', found: job.checkpoint?.records.length || 0,
      expected: job.checkpoint?.expected ?? null, name: job.checkpoint?.name, resuming: resume });
  } catch (error) {
    running = undefined;
    throw error;
  }
  void capture(job).catch(() => {});
  return { ok: true };
}

async function cancelCapture() {
  if (running?.status.phase !== 'running') return { ok: true };
  const job = running;
  if (job.saving || job.status.finishing || job.status.pausing) throw new Error('Aktarma durumu kaydediliyor.');
  job.cancelled = true;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: job.tabId }, func: id => globalThis.placesVaultMaps?.cancel(id), args: [job.id],
    });
  } catch { /* the tab may already be closed */ }
  return { ok: true };
}

async function finishCapture() {
  const job = running;
  if (job?.status.phase !== 'running' || job.saving || job.status.finishing || job.status.pausing) return { ok: true };
  if (job.status.resuming || !job.status.found) throw new Error('Liste ilk yerleri yüklerken biraz bekle.');
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: job.tabId }, func: id => globalThis.placesVaultMaps?.finishEarly(id), args: [job.id],
  });
  if (job.status.phase === 'running' && !job.saving) {
    if (!result) throw new Error('Liste sekmesine erişilemedi. Google Haritalar’da listeyi tekrar aç.');
    job.stopAfterSave = true;
    await publish(job, { finishing: true });
  }
  return { ok: true };
}

async function pauseCapture() {
  const job = running;
  if (job?.status.phase !== 'running' || job.saving || job.status.finishing || job.status.pausing) return { ok: true };
  if (!job.status.canPause) throw new Error('Biraz bekle veya Okunanları kaydet’i kullan.');
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: job.tabId }, func: id => globalThis.placesVaultMaps?.pauseReading(id), args: [job.id],
  });
  if (job.status.phase === 'running' && !job.saving) {
    if (!result) throw new Error('Liste sekmesine erişilemedi.');
    await publish(job, { pausing: true });
  }
  return { ok: true };
}

async function discardCheckpoint() {
  if (discardingCheckpoint || running?.status.phase === 'running') throw new Error('Yürüyen işlem tamamlanınca taslağı silebilirsin.');
  discardingCheckpoint = true;
  try {
    await chrome.storage.local.remove(checkpointKey);
    await publish({ status: {} }, { phase: 'cancelled', message: 'Aktarma taslağı silindi.' });
    return { ok: true };
  } finally {
    discardingCheckpoint = false;
  }
}

async function showReady(tabId, ready) {
  if (ready) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#146C43' });
  await chrome.action.setBadgeText({ tabId, text: ready ? '✓' : '' });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === 'maps-panel' && sender.frameId === 0 && isMapsPage(sender.url) && Number.isInteger(sender.tab?.id)) {
    void showReady(sender.tab.id, ['list', 'lists'].includes(message.state)).then(respond, respond);
    return true;
  }
  if (sender.url !== popupUrl) return false;
  let operation;
  switch (message?.type) {
    case 'start-capture-all': operation = startCapture(message.tabId, false, true); break;
    case 'start-capture': operation = startCapture(message.tabId); break;
    case 'resume-capture': operation = startCapture(message.tabId, true); break;
    case 'pause-capture': operation = pauseCapture(); break;
    case 'discard-checkpoint': operation = discardCheckpoint(); break;
    case 'cancel-capture': operation = cancelCapture(); break;
    case 'finish-capture': operation = finishCapture(); break;
    case 'capture-status': operation = getStatus(); break;
    case 'clear-status': operation = clearStatus(); break;
    case 'open-archive': operation = openArchive(); break;
    case 'open-history': operation = openArchive(true); break;
  }
  if (!operation) return false;
  operation.then(respond, error => respond({ ok: false, message: error.message }));
  return true;
});
