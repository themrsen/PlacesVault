import { msg } from './i18n.mjs';
import { fold, newId, placeGapFields } from './places.mjs';

export const historyHash = '#aktarma-gecmisi';

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const validId = id => typeof id === 'string' && /^[a-z0-9-]{8,70}$/i.test(id);
const shortText = value => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ').slice(0, 250) : '';
const coverageFields = Object.entries(placeGapFields);
// Statuses that mean the place can no longer be visited. A temporary closure is left out: it comes and goes.
const closedStatuses = new Set(['closed_permanently', 'removed']);

// Places the archive already had that this import shows as closed for good or gone from Google Maps.
function newlyClosed(before, after, observed) {
  if (!observed?.size) return [];
  const previous = new Map(before.map(place => [place.id, place.sourceStatus]));
  return after.filter(place => observed.has(place.id) && previous.has(place.id) &&
    closedStatuses.has(place.sourceStatus) && previous.get(place.id) !== place.sourceStatus).map(place => place.id);
}

function importCoverage(places, observed) {
  if (!observed?.size) return null;
  const missing = Object.fromEntries(coverageFields.map(([key]) => [key, 0]));
  let total = 0;
  let incomplete = 0;
  for (const place of places) {
    if (!observed.has(place.id)) continue;
    total += 1;
    let hasMissing = false;
    for (const [key, field] of coverageFields) {
      if (!field.missing(place)) continue;
      missing[key] += 1;
      hasMissing = true;
    }
    if (hasMissing) incomplete += 1;
  }
  return total ? { total, incomplete, missing } : null;
}

function readCoverage(value) {
  const total = count(value?.total);
  const incomplete = count(value?.incomplete);
  if (!total || incomplete === null || incomplete > total) return null;
  const missing = Object.fromEntries(coverageFields.map(([key]) => [key, count(value.missing?.[key])]));
  const values = Object.values(missing);
  if (values.some(amount => amount === null || amount > incomplete) ||
    values.reduce((sum, amount) => sum + amount, 0) < incomplete) return null;
  return { total, incomplete, missing };
}

function readHistoryEntry(value) {
  if (!value || !validId(value.id) ||
    !['maps', 'google-saved', 'takeout', 'file'].includes(value.source)) return null;
  const date = count(value.date);
  if (!date || date > 8.64e15 || !shortText(value.title)) return null;
  const coverage = value.rejected === true ? null : readCoverage(value.coverage);
  const lists = Array.isArray(value.lists) ? value.lists.flatMap(list => {
    const name = shortText(list?.name);
    return name && count(list.read) !== null ? [{ name, read: list.read }] : [];
  }) : [];
  return {
    id: value.id, date, title: shortText(value.title), source: value.source,
    sourceKey: value.source === 'maps' ? shortText(value.sourceKey) : '',
    expected: value.source === 'maps' ? count(value.expected) : null,
    initialExpected: value.source === 'maps' ? count(value.initialExpected) : null,
    previousRead: value.source === 'maps' ? count(value.previousRead) : null,
    read: count(value.read) ?? 0, added: count(value.added) ?? 0, matched: count(value.matched) ?? 0,
    duplicateRows: count(value.duplicateRows) ?? 0, pending: count(value.pending) ?? 0,
    skipped: count(value.skipped) ?? 0, issues: count(value.issues) ?? 0,
    reviews: count(value.reviews) ?? 0, updated: count(value.updated), limited: value.limited === true, lists,
    ...(coverage ? { coverage } : {}),
    ...(count(value.filtered) ? { filtered: value.filtered } : {}),
    ...(value.source === 'maps' && value.rejected === true ? { rejected: true } : {}),
    ...(Array.isArray(value.forgottenIds) && value.forgottenIds.some(validId) ? {
      forgottenIds: [...new Set(value.forgottenIds.filter(validId))],
    } : {}),
    ...(value.source === 'maps' && Array.isArray(value.unseenIds) ? {
      unseenIds: [...new Set(value.unseenIds.filter(validId))],
    } : {}),
    ...(Array.isArray(value.closedIds) && value.closedIds.some(validId) ? {
      closedIds: [...new Set(value.closedIds.filter(validId))],
    } : {}),
  };
}

export function mergeImportHistory(...sources) {
  const entries = new Map();
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    for (const value of source) {
      const entry = readHistoryEntry(value);
      if (entry && !entries.has(entry.id)) entries.set(entry.id, entry);
    }
  }
  return [...entries.values()].sort((left, right) => right.date - left.date);
}

export function recordImport(vault, planned, result, restoredHistory = []) {
  const history = mergeImportHistory(vault.importHistory, restoredHistory);
  const places = planned.places ?? vault.places;
  const coverage = result.rejected ? null : importCoverage(places, result.observed);
  const closedIds = newlyClosed(vault.places, places, result.observed);
  const entry = readHistoryEntry({ ...result, coverage, closedIds, date: result.date ?? Date.now() });
  if (!entry || history.some(item => item.id === entry.id)) return { ...vault, ...planned, importHistory: history };

  if (entry.source === 'maps' && entry.sourceKey && entry.expected !== null) {
    const previous = history.find(item => item.source === 'maps' && item.sourceKey === entry.sourceKey);
    if (previous?.expected === entry.expected && previous.read <= entry.expected && entry.read <= entry.expected) {
      entry.previousRead = previous.read;
    }
  }
  return { ...vault, ...planned, importHistory: mergeImportHistory([entry], history) };
}

export function importStatus(entry) {
  if (entry.rejected || (entry.source === 'maps' && entry.expected !== null && entry.read > entry.expected)) return msg('Sayı uyuşmadı');
  if (entry.limited || entry.issues || entry.skipped ||
    (entry.expected !== null && entry.read < entry.expected)) return msg('Kısmi aktarma');
  if (entry.pending) return msg('Kontrol bekliyor');
  if (entry.source === 'maps' && entry.expected === null) return msg('Okuma bitti');
  return msg('Tamamlandı');
}

export function fileImportInfo(files, batch) {
  const takeoutPlaces = batch.takeout?.places || [];
  const places = [...batch.places, ...takeoutPlaces];
  const lists = new Map();
  for (const place of places) for (const name of place.lists) {
    const key = fold(name);
    if (!lists.has(key)) lists.set(key, { name, read: 0 });
    lists.get(key).read += 1;
  }
  return {
    id: newId(), source: batch.googleSaved ? 'google-saved' : takeoutPlaces.length || batch.takeout?.reviews.length ? 'takeout' : 'file',
    title: files.length === 1 ? files[0].name : msg`${files.length} dosya`,
    read: places.length, skipped: batch.skipped, filtered: batch.filtered, issues: batch.issues.length, lists: [...lists.values()],
  };
}
