import { msg } from './i18n.mjs';
import { fold, parseCsv, parseJson } from './places.mjs';
import { mergeImportHistory } from './history.mjs';

const decoder = new TextDecoder();
const fileLimit = 24 * 1024 * 1024;
const expandedLimit = 64 * 1024 * 1024;
const zipError = msg('ZIP arşivi okunamadı. Arşivi açıp CSV veya JSON dosyalarını ayrı ayrı seç.');
const largeZip = msg('ZIP64 veya bu ZIP dizini desteklenmiyor. Arşivi açıp CSV veya JSON dosyalarını ayrı ayrı seç.');
const textLimit = msg('Dosya 24 MB sınırını aşıyor. Daha küçük dosyalar seç.');
const batchLimit = msg('Okunacak konum dosyaları toplamda 64 MB sınırını aşıyor. Daha az dosya seçip tekrar dene.');
const checksumTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = checksumTable[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

async function zipDirectory(file) {
  const tailOffset = Math.max(0, file.size - 65557);
  const tail = new DataView(await file.slice(tailOffset).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0) {
    if (tail.getUint32(end, true) === 0x06054b50 && end + 22 + tail.getUint16(end + 20, true) === tail.byteLength) break;
    end -= 1;
  }
  if (end < 0 || tail.getUint16(end + 4, true) || tail.getUint16(end + 6, true)) throw new Error(zipError);
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff || size > fileLimit) throw new Error(largeZip);
  if (count !== tail.getUint16(end + 8, true) || offset + size > tailOffset + end) throw new Error(zipError);
  const directory = new DataView(await file.slice(offset, offset + size).arrayBuffer());
  const entries = [];
  let cursor = 0;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > directory.byteLength || directory.getUint32(cursor, true) !== 0x02014b50) throw new Error(zipError);
    const nameSize = directory.getUint16(cursor + 28, true);
    const nameOffset = cursor + 46;
    const endOfEntry = nameOffset + nameSize + directory.getUint16(cursor + 30, true) + directory.getUint16(cursor + 32, true);
    if (endOfEntry > directory.byteLength || directory.getUint16(cursor + 34, true)) throw new Error(zipError);
    const name = decoder.decode(new Uint8Array(directory.buffer, nameOffset, nameSize));
    entries.push({
      name,
      flags: directory.getUint16(cursor + 8, true),
      method: directory.getUint16(cursor + 10, true),
      crc: directory.getUint32(cursor + 16, true),
      compressed: directory.getUint32(cursor + 20, true),
      expanded: directory.getUint32(cursor + 24, true),
      offset: directory.getUint32(cursor + 42, true),
      directoryOffset: offset,
    });
    cursor = endOfEntry;
  }
  return entries;
}

async function zipText(archive, entry, signal) {
  signal?.throwIfAborted();
  if (entry.flags & 1) throw new Error(msg('ZIP parola korumalı. Arşivi açıp dosyaları ayrı ayrı seç.'));
  const header = new DataView(await archive.slice(entry.offset, entry.offset + 30).arrayBuffer());
  if (header.byteLength !== 30 || header.getUint32(0, true) !== 0x04034b50 ||
    header.getUint16(8, true) !== entry.method || (header.getUint16(6, true) & 1)) throw new Error(zipError);
  const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  if (start + entry.compressed > entry.directoryOffset) throw new Error(zipError);
  const blob = archive.slice(start, start + entry.compressed);
  let bytes;
  if (entry.method === 0) {
    bytes = new Uint8Array(await blob.arrayBuffer());
  } else if (entry.method === 8) {
    let decompressor;
    try { decompressor = new DecompressionStream('deflate-raw'); } catch {
      throw new Error(msg('Bu tarayıcı ZIP açamıyor. Arşivi açıp dosyaları ayrı ayrı seç.'));
    }
    const reader = blob.stream().pipeThrough(decompressor).getReader();
    bytes = new Uint8Array(entry.expanded);
    let position = 0;
    const abort = () => { void reader.cancel().catch(() => {}); };
    signal?.addEventListener('abort', abort, { once: true });
    try {
      while (true) {
        signal?.throwIfAborted();
        const { value, done } = await reader.read();
        if (done) break;
        if (position + value.length > bytes.length) {
          await reader.cancel();
          throw new Error(zipError);
        }
        bytes.set(value, position);
        position += value.length;
      }
    } finally {
      signal?.removeEventListener('abort', abort);
      reader.releaseLock();
    }
    if (position !== bytes.length) throw new Error(zipError);
  } else {
    throw new Error(zipError);
  }
  signal?.throwIfAborted();
  if (bytes.length !== entry.expanded || crc32(bytes) !== entry.crc) throw new Error(zipError);
  return decoder.decode(bytes);
}

const savedFolders = new Set([
  'saved', 'kaydedilenler', 'guardado', 'guardados', 'enregistrements', 'enregistres', 'gespeichert', 'salvati',
  'itens salvos', 'salvos', 'speicherungen', 'opgeslagen',
]);
const savedNames = new Set([
  'saved places', 'starred places', 'kaydedilen yerler', 'yildizli yerler', 'lugares guardados', 'lugares destacados',
  'lieux enregistres', 'lieux favoris', 'gespeicherte orte', 'markierte orte', 'luoghi salvati', 'locais salvos',
]);
const reviewNames = new Set(['reviews', 'yorumlar', 'resenas', 'avis', 'rezensionen', 'recensioni', 'avaliacoes']);
const mapsFolder = /^(?:google )?(?:maps|haritalar|mapas|cartes|karten|mappe|kaarten)(?:$|[ (])/;
const googleSavedManifest = name => fold(name).replaceAll('\\', '/') === 'portability/archive_browser.json';

function isPlaceEntry(name, takeout) {
  const parts = fold(name).split(/[\\/]/);
  if (parts.some(part => part === '__macosx' || part.startsWith('.'))) return false;
  const base = parts.pop();
  if (!takeout) return /\.(csv|json|geojson)$/.test(base);
  if (base.endsWith('.csv')) return parts.some(part => savedFolders.has(part));
  const stem = base.replace(/\.[^.]+$/, '');
  return /\.(json|geojson)$/.test(base) && parts.some(part => mapsFolder.test(part)) &&
    (savedNames.has(stem) || reviewNames.has(stem));
}

function parseText(input, name, takeout, mapsOnly = false) {
  if (/\.csv$/i.test(name)) return parseCsv(input, name, { takeout, mapsOnly });
  if (/\.(json|geojson)$/i.test(name)) {
    const stem = fold(name).replace(/\.[^.]+$/, '');
    const reviews = reviewNames.has(stem);
    const result = parseJson(input, name, { starred: savedNames.has(stem), reviews });
    if (result.backup) return result;
    return { ...result, takeout: takeout || result.takeout, reviews };
  }
  throw new Error(msg('ZIP, CSV, JSON veya GeoJSON dosyası seç.'));
}

export async function readFiles(files, { takeout: takeoutMode = false, signal, onProgress } = {}) {
  const results = { places: [], categories: [], issues: [], skipped: 0, filtered: 0, googleSaved: false, takeout: null, importHistory: [] };
  let total = 0;
  const accountFor = (expanded, compressed = expanded) => {
    if (expanded > fileLimit || compressed > fileLimit) throw new Error(textLimit);
    if (total + expanded > expandedLimit) throw new Error(batchLimit);
    total += expanded;
  };
  const append = ({ places, categories, skipped, filtered = 0, takeout, reviews, importHistory, categoryIcons }) => {
    if (categoryIcons) results.categoryIcons = { ...results.categoryIcons, ...categoryIcons };
    let target = results.places;
    if (takeout) {
      results.takeout ??= { places: [], reviews: [] };
      target = reviews ? results.takeout.reviews : results.takeout.places;
    }
    for (const place of places) target.push(place);
    for (const category of categories) results.categories.push(category);
    results.skipped += skipped;
    results.filtered += filtered;
    if (importHistory) results.importHistory = mergeImportHistory(results.importHistory, importHistory);
  };
  for (const [index, file] of files.entries()) {
    const progress = { file: file.name, current: index + 1, total: files.length };
    signal?.throwIfAborted();
    onProgress?.(progress);
    try {
      if (!/\.zip$/i.test(file.name)) {
        accountFor(file.size);
        const input = await file.text();
        signal?.throwIfAborted();
        append(parseText(input, file.name, takeoutMode));
        continue;
      }
      const entries = await zipDirectory(file);
      signal?.throwIfAborted();
      const googleSaved = /^PlacesVault-Google-Saved-\d+\.zip$/i.test(file.name);
      const takeout = googleSaved || entries.some(entry => /(?:^|[\\/])takeout[\\/]/i.test(entry.name));
      const candidates = entries.filter(entry => googleSaved ?
        /\.csv$/i.test(entry.name) && isPlaceEntry(entry.name, false) : isPlaceEntry(entry.name, takeout));
      if (googleSaved && entries.some(entry => googleSavedManifest(entry.name)) &&
        entries.every(entry => entry.name.endsWith('/') || googleSavedManifest(entry.name))) continue;
      if (!candidates.length) throw new Error(msg('Arşivde kaydedilmiş yer dosyası bulunamadı. Arşivi açıp ilgili CSV veya JSON dosyalarını seç.'));
      if (takeout && !googleSaved) {
        // Takeout splits saved lists and starred places into two products that are easy to miss.
        const parts = results.takeoutParts ??= { lists: false, starred: false, reviews: false };
        for (const entry of candidates) {
          const base = fold(entry.name).split(/[\\/]/).at(-1);
          if (base.endsWith('.csv')) parts.lists = true;
          else if (savedNames.has(base.replace(/\.[^.]+$/, ''))) parts.starred = true;
          else parts.reviews = true;
        }
      }
      for (const [entryIndex, entry] of candidates.entries()) {
        const name = entry.name.split(/[\\/]/).at(-1);
        onProgress?.({ ...progress, entry: entryIndex + 1, entries: candidates.length });
        try {
          accountFor(entry.expanded, entry.compressed);
          const input = await zipText(file, entry, signal);
          signal?.throwIfAborted();
          append(parseText(input, name, takeout || takeoutMode, googleSaved));
          if (googleSaved) results.googleSaved = true;
        } catch (error) {
          signal?.throwIfAborted();
          results.issues.push({ name, message: error.message });
        }
      }
    } catch (error) {
      signal?.throwIfAborted();
      results.issues.push({ name: file.name, message: error.message });
    }
  }
  signal?.throwIfAborted();
  return results;
}
