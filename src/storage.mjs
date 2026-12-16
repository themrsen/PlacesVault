import { msg } from './i18n.mjs';
import { categoryIconsValue, emptyVault } from './places.mjs';
import { normalizeVaultLabels } from './categorize.mjs';
import { mergeImportHistory } from './history.mjs';

const databaseName = 'PlacesVault';
const storeName = 'library';
const storageKey = 'placesvault-v1';
export const vaultChanges = 'placesvault-vault-changed';
// History entries are re-read so stored values written by older versions cannot break the history view.
// Category icons follow the categories: a renamed or deleted category takes its icon with it.
function normalizeVault(vault) {
  const normalized = normalizeVaultLabels(vault, true);
  return {
    ...normalized,
    ...(Array.isArray(normalized.importHistory) ? { importHistory: mergeImportHistory(normalized.importHistory) } : {}),
    ...(normalized.categoryIcons ? { categoryIcons: categoryIconsValue(normalized.categoryIcons, normalized.categories) } : {}),
  };
}
const changedVault = (vault, change) => normalizeVault({ ...vault, ...change(vault) });

function openDatabase() {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error(msg('Tarayıcıdaki arşiv başka bir sekmede açık.')));
    };
  });
}

function transact(database, change) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, change ? 'readwrite' : 'readonly');
    const store = transaction.objectStore(storeName);
    const read = store.get(storageKey);
    let value;
    let error;
    read.onsuccess = () => {
      try {
        value = normalizeVault(read.result || emptyVault());
        if (!change) return;
        value = changedVault(value, change);
        store.put(value, storageKey);
      } catch (failure) {
        error = failure;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(value);
    transaction.onabort = () => reject(error || transaction.error || new Error(msg('Kayıt tamamlanamadı.')));
  });
}

export async function openVault() {
  try {
    const database = await openDatabase();
    const vault = await transact(database);
    return { vault, persistent: true, read: () => transact(database), update: change => transact(database, change), close: () => database.close() };
  } catch {
    // Some browsers restrict IndexedDB for local HTML files.
  }
  try {
    const read = () => normalizeVault(JSON.parse(localStorage.getItem(storageKey) || 'null') || emptyVault());
    const vault = read();
    const probe = `${storageKey}-write-test`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    const write = change => {
      const updated = changedVault(read(), change);
      localStorage.setItem(storageKey, JSON.stringify(updated));
      return updated;
    };
    return {
      vault, persistent: true, read: async () => read(),
      update: async change => navigator.locks ? navigator.locks.request(storageKey, () => write(change)) : write(change),
    };
  } catch {
    let vault = emptyVault();
    return {
      vault, persistent: false, read: async () => vault,
      update: async change => { vault = changedVault(vault, change); return vault; },
    };
  }
}
