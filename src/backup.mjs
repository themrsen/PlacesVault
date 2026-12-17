import { uiLocale } from './i18n.mjs';
import { BACKUP_FORMAT, categoryIconsValue, deletedPlaces, timestampValue, uniqueLabels } from './places.mjs';
import { mergeImportHistory } from './history.mjs';

const day = 24 * 60 * 60 * 1000;
export const autoBackupInterval = 7 * day;
// A week without a backup is the point where the archive starts to warn.
export const backupWarningAge = 7 * day;
export const backupFolder = 'PlacesVault';
const relativeTime = new Intl.RelativeTimeFormat(uiLocale, { numeric: 'auto' });

export function backupSettings(vault) {
  const lastAt = timestampValue(vault.backup?.lastAt);
  return { lastAt, auto: vault.backup?.auto === true };
}

export function backupContent(vault, now = Date.now()) {
  const { places, categories, importHistory = [] } = vault;
  const categoryIcons = categoryIconsValue(vault.categoryIcons, categories);
  return JSON.stringify({ format: BACKUP_FORMAT, exportedAt: now, places, categories, importHistory, deleted: deletedPlaces(vault),
    ...(Object.keys(categoryIcons).length ? { categoryIcons } : {}) }, null, 2);
}

export const backupFileName = (now = Date.now()) => `PlacesVault-${uiLocale === 'tr' ? 'yedek' : 'backup'}-${new Date(now).toISOString().slice(0, 10)}.json`;

export function backupAge(lastAt, now = Date.now()) {
  const days = Math.floor(Math.max(0, now - lastAt) / day);
  if (days < 14) return relativeTime.format(-days, 'day');
  if (days < 60) return relativeTime.format(-Math.floor(days / 7), 'week');
  return relativeTime.format(-Math.floor(days / 30), 'month');
}

export function backupState(vault, now = Date.now()) {
  const { lastAt, auto } = backupSettings(vault);
  const places = vault.places.length;
  return {
    lastAt, auto,
    stale: places > 0 && (!lastAt || now - lastAt >= backupWarningAge),
    due: auto && places > 0 && (!lastAt || now - lastAt >= autoBackupInterval),
  };
}

export const recordBackup = (vault, now = Date.now()) => ({ backup: { ...vault.backup, lastAt: now } });
export const setAutoBackup = (vault, auto) => ({ backup: { ...vault.backup, auto } });

// Replacing keeps the archive's own backup settings; everything else comes from the backup file.
export function replaceWithBackup(vault, backup) {
  const ids = new Set();
  const places = backup.places.filter(place => !ids.has(place.id) && ids.add(place.id));
  return {
    ...vault, places, categories: uniqueLabels([...backup.categories, ...places.map(place => place.category)]),
    importHistory: mergeImportHistory(backup.importHistory), deleted: backup.deleted || [], categoryIcons: backup.categoryIcons || {},
  };
}
