import { msg, uiLocale } from './i18n.mjs';
const textValue = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

export const fold = value => textValue(value).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i');
const headerKey = value => fold(value).replace(/[^a-z0-9]/g, '');
const compact = value => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const fileLabel = name => name.split(/[\\/]/).at(-1).replace(/\.[^.]+$/, '');
const listValues = value => Array.isArray(value) ? value : textValue(value).split(/\s*\|\s*/);
export const newId = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');

export function uniqueLabels(values) {
  const seen = new Set();
  return values.map(textValue).filter(value => {
    const key = fold(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function safeLink(value) {
  try {
    const url = new URL(textValue(value).replace(/^www\./i, 'https://www.'));
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // Blank and malformed links still leave the place available for search.
  }
  return '';
}

// Account index and daily tracking values make the same place look different between captures.
const trackingParams = new Set(['authuser', 'entry', 'g_ep']);
const isGoogle = host => /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/i.test(host);

export function mapsLink(value) {
  const href = safeLink(value);
  if (!href) return '';
  const url = new URL(href);
  const googleMaps = isGoogle(url.hostname) && (
    url.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/.test(url.pathname) ||
    ['cid', 'ludocid', 'ftid', 'query_place_id'].some(key => url.searchParams.has(key)) ||
    url.searchParams.get('q')?.startsWith('place_id:')
  );
  const shortLink = url.hostname === 'maps.app.goo.gl' || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/')) ||
    (url.hostname === 'share.google' && url.pathname.length > 1) || (url.hostname === 'g.co' && url.pathname.startsWith('/kgs/'));
  if (!googleMaps && !shortLink) return '';
  const parts = url.search.slice(1).split('&');
  const kept = parts.filter(part => !trackingParams.has(part.split('=')[0]));
  if (kept.length < parts.length) url.search = kept.join('&');
  return url.href;
}

function coordinates(latitude, longitude) {
  const values = [latitude, longitude].map(textValue);
  const decimal = /^[+-]?\d+(?:[.,]\d+)?(?:e[+-]?\d+)?$/i;
  if (!values.every(value => decimal.test(value))) return [null, null];
  const numbers = values.map(value => Number(value.replace(',', '.')));
  if (Math.abs(numbers[0]) <= 90 && Math.abs(numbers[1]) <= 180) return numbers;
  return [null, null];
}

function coordsInLink(href) {
  if (!mapsLink(href)) return [null, null];
  const url = new URL(href);
  let path = url.pathname;
  try { path = decodeURIComponent(path); } catch { /* use the encoded path */ }
  const embedded = /^\/maps\/place\//.test(path) &&
    `${path}${url.searchParams.get('data') || ''}`.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)(?=!|$)/);
  const numericLocation = /^(?:loc:)?\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*\/?$/i;
  const search = /^\/maps\/search\/([^/]+)\/?$/.exec(path)?.[1];
  for (const candidate of [embedded, numericLocation.exec(url.searchParams.get('query') || ''),
    numericLocation.exec(url.searchParams.get('q') || ''), numericLocation.exec(search || '')]) {
    const [lat, lng] = coordinates(candidate?.[1], candidate?.[2]);
    if (lat !== null) return [lat, lng];
  }
  return [null, null];
}

const searchTypeNames = new Map([
  ['firin', 'bakery'], ['pastane', 'patisserie'], ['kafe', 'cafe'], ['restoran', 'restaurant'],
  ['alman restorani', 'German restaurant'], ['iran restorani', 'Persian restaurant'],
  ['otel', 'hotel'], ['yuruyus alani', 'hiking area'],
]);

function mapSearchQuery(place) {
  const type = searchTypeNames.get(fold(place.sourceCategory)) || place.sourceCategory;
  const name = ` ${compact(place.name)} `;
  const qualifier = !place.address && compact(type) && !name.includes(` ${compact(type)} `) ? type : '';
  return uniqueLabels([place.name, qualifier, place.address, place.city, place.region, place.country]).join(', ');
}

function mapSearchUrl(query, placeId) {
  const params = new URLSearchParams({ api: '1', query });
  if (placeId) params.set('query_place_id', placeId);
  return `https://www.google.com/maps/search/?${params}`;
}

export function directMapLink(place) {
  const stored = mapsLink(place.mapsUrl);
  if (uniqueLinkKeys(stored).length) return stored;
  const keys = googlePlaceKeys(place);
  const ids = keys.flatMap(key => key.match(/^google:([\w-]{3,256})$/)?.[1] || []);
  if (ids.length === 1) return mapSearchUrl(mapSearchQuery(place), ids[0]);
  const cids = keys.flatMap(key => key.match(/^cid:(\d{1,20})$/)?.[1] || []);
  if (cids.length === 1) return `https://www.google.com/maps?cid=${cids[0]}`;
  return '';
}

export function mapTarget(place) {
  const direct = directMapLink(place);
  if (direct) return { url: direct, kind: 'place' };
  if (typeof place.latitude === 'number' && typeof place.longitude === 'number') {
    return { url: mapSearchUrl(`${place.latitude},${place.longitude}`), kind: 'point' };
  }
  return { url: mapSearchUrl(mapSearchQuery(place)), kind: 'search' };
}

export const googleLink = place => mapTarget(place).url;

const detailFields = ['region', 'country', 'phone', 'rating', 'reviewCount', 'hours', 'sourceCategory', 'published', 'placeId'];
const stringFields = ['name', 'address', 'city', ...detailFields];
const urlFields = ['mapsUrl', 'website', 'photoUrl'];
const googleDetails = ['rating', 'reviewCount'];

export function ratingValue(value) {
  const raw = textValue(value);
  if (!/^\d(?:[.,]\d+)?$/.test(raw)) return null;
  const rating = Number(raw.replace(',', '.'));
  return rating >= 1 && rating <= 5 ? rating : null;
}

export function reviewCountValue(value) {
  const raw = textValue(value).replace(/^\((.*)\)$/, '$1').trim();
  if (!/^(?:\d+|\d{1,3}(?:[.,\s'’]\d{3})+)$/u.test(raw)) return null;
  const count = Number(raw.replace(/\D/g, ''));
  return Number.isSafeInteger(count) ? count : null;
}

// A dropped pin has no Google place page; its coordinate link is already the complete link.
export function droppedPin(place) {
  const href = mapsLink(place.mapsUrl);
  return Boolean(href) && !/^\/maps\/place\//.test(new URL(href).pathname) && coordsInLink(href)[0] !== null;
}

export const placeGapFields = Object.freeze({
  link: { label: msg('Harita bağlantısı'), missing: place => !directMapLink(place) && !droppedPin(place) },
  coordinates: { label: msg('Koordinat'), missing: place => !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) },
  rating: { label: msg('Google puanı'), missing: place => ratingValue(place.rating) === null },
  reviews: { label: msg('Yorum sayısı'), missing: place => reviewCountValue(place.reviewCount) === null },
  category: { label: msg('Google kategorisi'), missing: place => !textValue(place.sourceCategory) },
});

export function parseRatingLine(value) {
  const line = textValue(value).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  const fields = line.match(/^([1-5](?:[.,]\d+)?)\s*[★⭐☆\s]*(?:yıldız|puan|stars?)?\s*(?:\(\s*(\d[\d.,\s'’]*)\s*(?:yorum|reviews?|reseñas?)?\s*\)|[·•⋅]\s*(\d[\d.,\s'’]*)\s*(?:yorum|reviews?|reseñas?))$/iu);
  if (!fields) return null;
  const rating = ratingValue(fields[1]);
  const reviewCount = reviewCountValue(fields[2] || fields[3]);
  return rating === null || reviewCount === null ? null : { rating: String(rating), reviewCount: String(reviewCount) };
}

export const visitStatusLabels = Object.freeze({ planned: msg('Planlandı'), visited: msg('Ziyaret edildi') });
export const visitStatusValue = value => typeof value === 'string' && Object.hasOwn(visitStatusLabels, value) ? value : '';
export const sourceStatusLabels = Object.freeze({
  removed: msg('Bu yer artık yok'), closed_permanently: msg('Kalıcı olarak kapalı'),
  closed_temporarily: msg('Geçici olarak kapalı'), operational: msg('Faaliyette'),
});
const sourceStatusValue = value => {
  const key = textValue(value).toLowerCase();
  return Object.hasOwn(sourceStatusLabels, key) ? key : '';
};
export const timestampValue = value => Number.isSafeInteger(value) && value > 0 && value <= 8.64e15 ? value : null;
export const personalTagsValue = value => uniqueLabels(Array.isArray(value) ? value : textValue(value).split(/[,|\n]/));

export function makePlace(fields) {
  const place = Object.fromEntries(stringFields.map(key => [key, textValue(fields[key])]));
  place.rating = String(ratingValue(place.rating) ?? place.rating);
  place.reviewCount = String(reviewCountValue(place.reviewCount) ?? place.reviewCount);
  place.identities = Array.isArray(fields.identities) ? [...new Set(fields.identities.map(textValue).filter(Boolean))] : [];
  if (place.sourceCategory && ['list', 'details'].includes(fields.categoryLabelSource)) {
    place.categoryLabelSource = fields.categoryLabelSource;
  }
  const originalType = textValue(fields.originalSourceCategory);
  if (place.sourceCategory && originalType && originalType !== place.sourceCategory) place.originalSourceCategory = originalType;
  place.mapsUrl = mapsLink(fields.mapsUrl);
  place.website = safeLink(fields.website) || (!place.mapsUrl ? safeLink(fields.mapsUrl) : '');
  place.photoUrl = safeLink(fields.photoUrl);
  const exact = coordinates(fields.latitude, fields.longitude);
  [place.latitude, place.longitude] = exact[0] === null ? coordsInLink(place.mapsUrl) : exact;
  if (!place.name) {
    place.name = place.address || (place.latitude !== null ? `${place.latitude}, ${place.longitude}` : '');
    if (!place.name && place.mapsUrl) place.name = msg('Adsız yer');
  }
  if (!place.name) return null;

  const notes = Array.isArray(fields.sourceNotes) ? fields.sourceNotes : [];
  const personalTags = personalTagsValue(fields.personalTags);
  const visitStatus = visitStatusValue(fields.visitStatus);
  const sourceStatus = sourceStatusValue(fields.sourceStatus);
  const category = textValue(fields.category);
  const myReview = {
    rating: ratingValue(fields.myReview?.rating ?? fields.myGoogleRating),
    text: textValue(fields.myReview?.text ?? fields.myGoogleReview),
    date: textValue(fields.myReview?.date ?? fields.myGoogleReviewDate),
  };
  return {
    ...place,
    id: /^[a-z0-9-]{8,70}$/i.test(textValue(fields.id)) ? textValue(fields.id) : newId(),
    category,
    note: textValue(fields.note),
    lists: uniqueLabels(listValues(fields.lists)),
    tags: uniqueLabels(listValues(fields.tags)),
    sourceNotes: uniqueNotes(notes.map(item => ({ list: textValue(item?.list), text: textValue(item?.text) }))),
    ...(personalTags.length ? { personalTags } : {}),
    ...(visitStatus ? { visitStatus } : {}),
    ...(sourceStatus ? { sourceStatus } : {}),
    ...((category ? ['kept', 'changed'] : ['removed']).includes(fields.categoryReview) ? { categoryReview: fields.categoryReview } : {}),
    ...(category && fields.categoryNew === true ? { categoryNew: true } : {}),
    ...(!category && fields.categorySuggestionDismissed === true ? { categorySuggestionDismissed: true } : {}),
    ...(myReview.rating !== null || myReview.text ? { myReview } : {}),
    ...(timestampValue(fields.addedAt) ? { addedAt: fields.addedAt } : {}),
    ...(timestampValue(fields.savedAt) ? { savedAt: fields.savedAt } : {}),
  };
}

function uniqueNotes(notes) {
  const seen = new Set();
  return notes.filter(note => {
    const key = JSON.stringify([fold(note.list), note.text]);
    if (!note.text || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const aliases = {
  name: ['name', 'title', 'place name', 'business name', 'ad', 'yer adı', 'isim', 'başlık', 'nombre', 'título', 'nom', 'titel'],
  address: ['full address', 'address', 'formatted address', 'formattedAddress', 'adres', 'dirección', 'adresse'],
  city: ['city', 'town', 'locality', 'şehir', 'il', 'ciudad', 'ville'],
  region: ['state', 'region', 'province', 'bölge', 'provincia'],
  country: ['country', 'country code', 'ülke', 'país', 'pays'],
  latitude: ['latitude', 'lat', 'enlem', 'latitud'],
  longitude: ['longitude', 'lon', 'lng', 'boylam', 'longitud'],
  mapsUrl: ['google maps url', 'google maps link', 'maps url', 'maps link', 'map url', 'map link', 'google map url', 'url', 'link', 'enlace', 'harita bağlantısı'],
  website: ['website', 'web url', 'website URL', 'web sitesi', 'sitio web'],
  photoUrl: ['photo url', 'image url', 'photo link', 'fotoğraf bağlantısı'],
  phone: ['phone', 'phone number', 'telephone', 'telefon', 'teléfono'],
  rating: ['rating', 'google rating', 'puan', 'valoración'],
  reviewCount: ['review count', 'reviews', 'number of reviews', 'reviews count', 'numReviews', 'yorum sayısı', 'reseñas'],
  hours: ['opening hours', 'business hours', 'openingTimes', 'hours', 'çalışma saatleri', 'horario'],
  sourceCategory: ['category', 'categories', 'main category', 'primary category', 'business category', 'kategori', 'categoría', 'catégorie', 'tür'],
  sourceStatus: ['google maps status', 'business status', 'haritalar durumu'],
  myGoogleRating: ['my google rating'],
  myGoogleReview: ['my google review'],
  myGoogleReviewDate: ['my google review date'],
  published: ['published', 'date added', 'added at', 'saved at', 'eklenme tarihi'],
  placeId: ['place id', 'google place id'],
  note: ['note', 'notes', 'not', 'notlar', 'nota', 'notas', 'notiz'],
  comment: ['comment', 'yorum', 'comentario'],
  tags: ['tags', 'etiketler', 'etiquetas'],
  lists: ['list', 'list name', 'lists', 'list names', 'liste', 'listeler', 'lista', 'listas'],
  ownCategory: ['placesvault category'],
  ownNote: ['placesvault note'],
  personalTags: ['placesvault tags', 'kişisel etiketler'],
  visitStatus: ['placesvault visit status', 'ziyaret durumu'],
  ownCsvDetails: ['placesvault details'],
};
const headers = new Map(Object.entries(aliases).flatMap(([field, names]) => names.map(name => [headerKey(name), field])));

function csvRows(input, separator, limit = Infinity) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && !cell.trim()) {
      quoted = true;
    } else if (char === separator) {
      row.push(cell);
      cell = '';
    } else if (char === '\r' || char === '\n') {
      row.push(cell);
      rows.push(row);
      if (rows.length >= limit) return rows;
      row = [];
      cell = '';
      if (char === '\r' && input[index + 1] === '\n') index += 1;
    } else {
      cell += char;
    }
  }
  if (quoted) return Number.isFinite(limit) ? rows : null;
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

const csvProtectedStart = /^['=+@＝＋＠－-]/u;
const csvEscapePrefix = /^'(?=['=+@＝＋＠－-])/u;

function ownCsvDetails(value) {
  if (!value) return null;
  try {
    const data = JSON.parse(value);
    if (data?.version === 1 && [data.lists, data.tags, data.sourceNotes].every(Array.isArray)) return data;
  } catch { /* Older exports and ordinary CSV files have no PlacesVault details. */ }
  return null;
}

export function parseCsv(input, name, { takeout = false, mapsOnly = false } = {}) {
  const clean = input.replace(/^\ufeff/, '');
  let table;
  let namesOnly;
  for (const separator of [',', ';', '\t']) {
    const rows = csvRows(clean, separator, 32);
    for (let index = 0; index < Math.min(rows.length, 32); index += 1) {
      const keys = rows[index].map(value => headers.get(headerKey(value)));
      const score = new Set(keys.filter(Boolean)).size;
      if (!(keys.includes('name') || keys.includes('mapsUrl')) || score < 2) continue;
      if (!table || score > table.score) table = { keys, separator, index, score, raw: rows[index] };
      break;
    }
    if (!namesOnly && rows[0]?.length === 1 && headers.get(headerKey(rows[0][0])) === 'name') {
      namesOnly = { keys: ['name'], separator, index: 0, raw: rows[0] };
    }
  }
  table ||= namesOnly;
  if (!table) throw new Error(msg('CSV sütunları tanınmadı. Google Takeout veya yer listesi CSV’sini seç.'));
  const rows = csvRows(clean, table.separator);
  if (!rows) throw new Error(msg('CSV satırlarından birinde kapanmamış tırnak var. Dosyayı düzeltip tekrar seç.'));

  const googleList = table.raw.some(value => ['title', 'başlık', 'título', 'titel'].map(fold).includes(fold(value))) &&
    table.raw.some(value => ['url', 'link', 'enlace'].includes(fold(value))) &&
    !table.keys.some(key => ['address', 'latitude', 'city', 'ownCategory'].includes(key));
  if (mapsOnly && (!googleList || !table.keys.includes('note') || !table.keys.includes('comment'))) {
    throw new Error(msg('Google Kaydedilenler CSV sütunları tanınmadı.'));
  }
  const places = [];
  const sourceRows = new Map();
  const fromTakeout = takeout || (googleList && table.keys.includes('tags') && table.keys.includes('comment'));
  const list = fileLabel(name);
  let skipped = 0;
  let filtered = 0;
  for (const row of rows.slice(table.index + 1)) {
    if (!row.some(value => value.trim())) continue;
    const fields = Object.fromEntries(table.keys.flatMap((key, index) => key ? [[key, row[index]]] : []));
    if (mapsOnly || (googleList && fields.mapsUrl?.trim())) {
      const savedLink = mapsLink(fields.mapsUrl);
      if (!savedLink || (mapsOnly && ['share.google', 'g.co'].includes(new URL(savedLink).hostname))) {
        filtered += 1;
        continue;
      }
    }
    const details = ownCsvDetails(fields.ownCsvDetails);
    if (details) for (const key of Object.keys(fields)) fields[key] = fields[key]?.replace(csvEscapePrefix, '');
    const sourceNotes = details?.sourceNotes || [fields.note, fields.comment].map(text => ({ list, text }));
    const place = makePlace({
      ...fields, sourceNotes, note: fields.ownNote, category: fields.ownCategory,
      lists: details?.lists || (fields.lists === undefined ? [list] : fields.lists),
      tags: details?.tags || fields.tags,
      personalTags: Array.isArray(details?.personalTags) ? details.personalTags : fields.personalTags,
      categoryNew: details?.categoryNew, categorySuggestionDismissed: details?.categorySuggestionDismissed,
      categoryLabelSource: details?.categoryLabelSource, originalSourceCategory: details?.originalSourceCategory, categoryReview: details?.categoryReview,
    });
    if (!place) {
      skipped += 1;
      continue;
    }
    if (fromTakeout && !place.mapsUrl && place.latitude === null && !place.address && !place.placeId) {
      const signature = JSON.stringify([fold(list), fold(place.name), place.sourceNotes.map(note => note.text), place.tags]);
      const occurrence = (sourceRows.get(signature) || 0) + 1;
      sourceRows.set(signature, occurrence);
      place.identities.push(`takeout-row:${signature}|${occurrence}`);
    }
    places.push(place);
  }
  return { places, categories: [], skipped, filtered, takeout: fromTakeout };
}

export const BACKUP_FORMAT = 'placesvault-v1';

// Icons a person picked for categories, by folded category name. An icon is one short emoji or flag; anything else,
// and the icon of a category that no longer exists, is left out.
const iconMark = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
export function categoryIconValue(value) {
  const icon = typeof value === 'string' ? value.trim() : '';
  return icon.length <= 16 && iconMark.test(icon) && !/[\p{L}\p{N}]/u.test(icon) ? icon : '';
}

export function categoryIconsValue(icons, categories) {
  const names = new Set(categories.map(fold));
  return Object.fromEntries(Object.entries(icons && typeof icons === 'object' ? icons : {}).flatMap(([name, value]) => {
    const icon = categoryIconValue(value);
    return icon && names.has(fold(name)) ? [[fold(name), icon]] : [];
  }));
}

function geoPlace(feature, list, asReview) {
  if (feature?.type !== 'Feature' || (feature.geometry && feature.geometry.type !== 'Point')) return null;
  const properties = feature.properties || {};
  const supplied = properties.location || properties.Location || feature.location;
  const location = (Array.isArray(supplied) ? supplied[0] : supplied) || {};
  const geo = location['Geo Coordinates'] || {};
  const point = feature.geometry?.coordinates || [];
  const googleUrl = properties['Google Maps URL'] || properties.google_maps_url || feature.google_maps_url;
  let latitude = geo.Latitude ?? point[1];
  let longitude = geo.Longitude ?? point[0];
  if ((supplied || googleUrl) && textValue(latitude) && textValue(longitude) && Number(latitude) === 0 && Number(longitude) === 0) {
    [latitude, longitude] = [null, null];
  }
  return makePlace({
    name: properties.name || properties.title || properties.Title || location.name || location['Business Name'],
    address: properties.address || location.address || location.Address,
    city: properties.city, region: properties.region, country: properties.country || location.country_code || location['Country Code'],
    latitude, longitude,
    mapsUrl: properties.mapsUrl || googleUrl || properties.url,
    published: asReview ? '' : properties.published || properties.Published || properties.date || feature.date,
    category: properties.category, note: properties.note, tags: properties.tags,
    personalTags: properties.personalTags, visitStatus: properties.visitStatus, sourceStatus: properties.sourceStatus,
    categoryNew: properties.categoryNew, categorySuggestionDismissed: properties.categorySuggestionDismissed,
    phone: properties.phone, website: properties.website, hours: properties.hours,
    photoUrl: properties.photoUrl, placeId: properties.placeId,
    sourceCategory: properties.sourceCategory, categoryLabelSource: properties.categoryLabelSource,
    originalSourceCategory: properties.originalSourceCategory, categoryReview: properties.categoryReview,
    rating: properties.rating, reviewCount: properties.reviewCount,
    sourceNotes: properties.sourceNotes,
    lists: asReview ? [] : properties.lists === undefined ? [list] : properties.lists,
    myReview: asReview ? {
      rating: properties.five_star_rating_published ?? properties['Star Rating'],
      text: properties.review_text_published ?? properties['Review Comment'],
      date: properties.date ?? properties.Published ?? feature.date,
    } : properties.myReview,
  });
}

export function parseJson(input, name, { starred = false, reviews = false } = {}) {
  let data;
  try { data = JSON.parse(input.replace(/^\ufeff/, '')); } catch {
    throw new Error(msg('JSON dosyası okunamadı.'));
  }
  if (data?.format === BACKUP_FORMAT && Array.isArray(data.places)) {
    const places = data.places.map(place => makePlace(place || {})).filter(Boolean);
    const categories = uniqueLabels(Array.isArray(data.categories) ? data.categories : []);
    const categoryIcons = categoryIconsValue(data.categoryIcons, categories);
    return {
      places, categories, skipped: data.places.length - places.length, backup: true, importHistory: data.importHistory,
      ...(Object.keys(categoryIcons).length ? { categoryIcons } : {}),
      deleted: readDeleted(data.deleted),
      ...(timestampValue(data.exportedAt) ? { exportedAt: data.exportedAt } : {}),
    };
  }
  const features = data?.type === 'Feature' ? [data] : data?.features;
  if (!Array.isArray(features)) throw new Error(msg('PlacesVault yedeği veya GeoJSON konum dosyası seç.'));
  const list = starred ? msg('Yıldızlı yerler') : fileLabel(name);
  const places = features.map(feature => geoPlace(feature, list, reviews)).filter(Boolean);
  return { places, categories: [], skipped: features.length - places.length, takeout: starred || reviews };
}

const featureId = /^0x[\da-f]+:(0x[\da-f]{1,16})$/i;
const placeFeature = /!1s(0x[\da-f]+:0x[\da-f]{1,16})(?=!|$)/i;

function mapsPlaceData(url) {
  if (!/^\/maps\/(?:place|search)\//.test(url.pathname)) return '';
  const data = url.searchParams.get('data') || url.pathname.match(/\/data=(.+)$/)?.[1] || '';
  try { return decodeURIComponent(data); } catch { return data; }
}

function uniqueLinkKeys(href) {
  if (!mapsLink(href)) return [];
  const url = new URL(href);
  const keys = [];
  const cid = url.searchParams.get('cid') || url.searchParams.get('ludocid');
  const data = mapsPlaceData(url);
  const ftid = url.searchParams.get('ftid') || data.match(placeFeature)?.[1] || data;
  const hex = ftid.match(featureId)?.[1];
  if (/^\d{1,20}$/.test(cid)) keys.push(`cid:${BigInt(cid)}`);
  if (hex) keys.push(`cid:${BigInt(hex)}`);
  const id = url.searchParams.get('query_place_id') || url.searchParams.get('place_id') ||
    url.searchParams.get('q')?.match(/^place_id:(\S+)$/)?.[1] || data.match(/!(?:1s|19s)(ChI[\w-]+)(?=!|$)/)?.[1];
  if (id && /^[\w-]{3,256}$/.test(id)) keys.push(`google:${id}`);
  if (url.pathname.length > 1 && ['maps.app.goo.gl', 'goo.gl', 'share.google', 'g.co'].includes(url.hostname)) {
    keys.push(`short:${url.hostname}${url.pathname.replace(/\/$/, '')}`);
  }
  return keys;
}

function storedPlaceIdentities(place) {
  const identities = place.identities || [];
  if (!identities.some(key => key.startsWith('cid:'))) return identities;
  const href = mapsLink(place.mapsUrl);
  if (!href) return identities;
  const data = mapsPlaceData(new URL(href));
  // Older captures sometimes stored the surrounding map context as a place identity.
  const context = data.match(/!5s0x[\da-f]+:(0x[\da-f]{1,16})(?=!|$)/i)?.[1];
  const feature = (data.match(placeFeature)?.[1] || '').match(featureId)?.[1];
  if (!context || !feature || BigInt(context) === BigInt(feature)) return identities;
  return identities.filter(key => key !== `cid:${BigInt(context)}`);
}

export function googlePlaceKeys(place) {
  const keys = [...uniqueLinkKeys(place.mapsUrl), ...storedPlaceIdentities(place).filter(key => /^(?:cid|google|short):/.test(key))];
  if (place.placeId) keys.unshift(`google:${place.placeId}`);
  return [...new Set(keys)];
}

function placeKeys(place) {
  const keys = [...googlePlaceKeys(place), ...storedPlaceIdentities(place)];
  const name = compact(place.name);
  if (place.address) keys.push(`address:${name}|${compact(place.address)}|${compact(place.city)}`);
  if (place.latitude !== null) keys.push(`point:${name}|${place.latitude.toFixed(5)}|${place.longitude.toFixed(5)}`);
  if (place.mapsUrl) {
    const url = new URL(mapsLink(place.mapsUrl) || place.mapsUrl);
    url.hash = '';
    url.searchParams.sort();
    keys.push(`link:${name}|${url.host}${url.pathname}${url.search}`);
  }
  if (!keys.length) {
    for (const list of place.lists) keys.push(`row:${name}|${fold(list)}|${compact(place.city)}|${compact(place.country)}`);
  }
  return Array.from(new Set(keys));
}

export function compatiblePlaceKeys(left, right) {
  for (const prefix of ['cid:', 'google:']) {
    const a = left.filter(key => key.startsWith(prefix));
    const b = right.filter(key => key.startsWith(prefix));
    if (a.length && b.length && !a.some(key => b.includes(key))) return false;
  }
  return true;
}

export function mergePlace(existing, incoming, { keys, refreshGoogleDetails = false } = {}) {
  const merged = { ...existing };
  for (const field of [...stringFields, ...urlFields, 'note']) {
    if (!merged[field]) merged[field] = incoming[field];
  }
  if (!merged.category && !merged.categorySuggestionDismissed && incoming.category) {
    merged.category = incoming.category;
    if (incoming.categoryNew) merged.categoryNew = true;
    if (incoming.categoryReview) merged.categoryReview = incoming.categoryReview;
  }
  if (!merged.category && incoming.categorySuggestionDismissed) {
    merged.categorySuggestionDismissed = true;
    if (incoming.categoryReview === 'removed') merged.categoryReview = 'removed';
  }
  if (!mapsLink(existing.mapsUrl)) {
    merged.website ||= safeLink(existing.mapsUrl);
    merged.mapsUrl = mapsLink(incoming.mapsUrl);
  } else if (!uniqueLinkKeys(existing.mapsUrl).length) {
    merged.mapsUrl = directMapLink(incoming) || merged.mapsUrl;
  }
  if (refreshGoogleDetails && googleDetails.every(field => incoming[field])) {
    for (const field of googleDetails) merged[field] = incoming[field];
  }
  if (incoming.sourceCategory && (!existing.sourceCategory || (refreshGoogleDetails &&
    (incoming.categoryLabelSource === 'details' || existing.categoryLabelSource !== 'details')))) {
    merged.sourceCategory = incoming.sourceCategory;
    if (incoming.originalSourceCategory) merged.originalSourceCategory = incoming.originalSourceCategory;
    else delete merged.originalSourceCategory;
    if (incoming.categoryLabelSource) merged.categoryLabelSource = incoming.categoryLabelSource;
    else delete merged.categoryLabelSource;
  }
  if (incoming.sourceStatus && (!existing.sourceStatus || refreshGoogleDetails)) merged.sourceStatus = incoming.sourceStatus;
  if (existing.latitude === null) {
    merged.latitude = incoming.latitude;
    merged.longitude = incoming.longitude;
  }
  merged.lists = uniqueLabels([...existing.lists, ...incoming.lists]);
  merged.tags = uniqueLabels([...existing.tags, ...incoming.tags]);
  if (incoming.personalTags?.length) merged.personalTags = uniqueLabels([...(existing.personalTags || []), ...incoming.personalTags]);
  if (!merged.visitStatus && incoming.visitStatus) merged.visitStatus = incoming.visitStatus;
  merged.sourceNotes = uniqueNotes([...existing.sourceNotes, ...incoming.sourceNotes]);
  if (!merged.myReview && incoming.myReview) merged.myReview = incoming.myReview;
  // A place saved to several lists keeps the first time it was saved.
  if (incoming.savedAt && !(merged.savedAt <= incoming.savedAt)) merged.savedAt = incoming.savedAt;
  merged.identities = [...new Set([
    ...storedPlaceIdentities(existing), ...(keys || [...placeKeys(existing), ...placeKeys(incoming)]), ...placeKeys(merged),
  ])];
  return merged;
}

export const emptyVault = () => ({ places: [], categories: [] });

// Places the person deleted are kept aside with the time of deletion, so importing the same Google list again
// does not bring them back. Only the most recent ones are kept.
export const deletedLimit = 5000;
export const deletedPlaces = vault => Array.isArray(vault.deleted) ? vault.deleted : [];

export function readDeleted(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  return value.flatMap(item => {
    const place = makePlace(item || {});
    if (!place || !timestampValue(item.deletedAt) || ids.has(place.id)) return [];
    ids.add(place.id);
    return [{ ...place, deletedAt: item.deletedAt }];
  }).slice(-deletedLimit);
}

export function deletedMatcher(deleted) {
  const index = new Map();
  const keysById = new Map();
  for (const place of deleted) {
    const keys = placeKeys(place);
    keysById.set(place.id, keys);
    for (const key of keys) index.set(key, [...index.get(key) || [], place]);
  }
  return place => {
    const keys = placeKeys(place);
    return keys.flatMap(key => index.get(key) || []).find(candidate => compatiblePlaceKeys(keys, keysById.get(candidate.id)));
  };
}

export function mergeImport(vault, incoming, categories, { refreshGoogleDetails = false, now = Date.now(), deleted = [] } = {}) {
  const places = new Map(vault.places.map(place => [place.id, place]));
  const index = new Map();
  const keysById = new Map();
  const observed = new Set();
  const remember = (id, keys) => {
    keysById.set(id, keys);
    for (const key of keys) {
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(id);
    }
  };
  for (const place of places.values()) remember(place.id, placeKeys(place));
  const wasDeleted = deletedMatcher(deleted);
  const forgotten = new Set();
  let added = 0;
  let merged = 0;

  for (const place of incoming) {
    const keys = placeKeys(place);
    let match = places.get(place.id);
    if (match && !compatiblePlaceKeys(keys, keysById.get(match.id))) match = undefined;
    for (const key of keys) {
      if (match) break;
      const candidates = Array.from(index.get(key) || []).filter(id => compatiblePlaceKeys(keys, keysById.get(id)));
      if (candidates.length === 1) match = places.get(candidates[0]);
    }
    if (match) {
      const allKeys = [...keysById.get(match.id), ...keys];
      const mergedPlace = mergePlace(match, place, { keys: allKeys, refreshGoogleDetails });
      places.set(match.id, mergedPlace);
      remember(match.id, mergedPlace.identities);
      observed.add(match.id);
      merged += 1;
    } else {
      const tombstone = wasDeleted(place);
      if (tombstone) {
        forgotten.add(tombstone.id);
        continue;
      }
      const id = places.has(place.id) ? newId() : place.id;
      const addedAt = place.addedAt ?? now;
      places.set(id, { ...place, id, identities: keys, ...(addedAt ? { addedAt } : {}) });
      remember(id, keys);
      observed.add(id);
      added += 1;
    }
  }
  return {
    places: [...places.values()],
    categories: uniqueLabels([...vault.categories, ...categories, ...[...places.values()].map(place => place.category)]),
    added, merged, observed, forgotten: [...forgotten],
  };
}

// Words the place isn't saved with can be added, such as the country's name in Turkish.
export function matchesSearch(place, query, also = []) {
  const haystack = fold([
    ...also, place.name, place.address, place.city, place.region, place.country, place.category, place.sourceCategory, place.note,
    place.mapsUrl, place.myReview?.text, ...place.lists, ...place.tags, ...place.sourceNotes.map(note => note.text),
    ...(place.personalTags || []), visitStatusLabels[visitStatusValue(place.visitStatus)], sourceStatusLabels[place.sourceStatus],
  ].join(' '));
  return query.split(/\s+/).every(word => haystack.includes(word));
}

const csvColumns = [
  ['Name', 'name'], ['Full address', 'address'], ['City', 'city'], ['Region', 'region'], ['Country', 'country'],
  ['Google Maps URL', 'mapsUrl'], ['Latitude', 'latitude'], ['Longitude', 'longitude'], ['Lists', 'lists'],
  ['PlacesVault category', 'category'], ['PlacesVault note', 'note'], ['Note', 'sourceNotes'], ['Tags', 'tags'],
  ['PlacesVault tags', 'personalTags'], ['PlacesVault visit status', 'visitStatus'],
  ['Category', 'sourceCategory'], ['Google Maps status', 'sourceStatus'], ['Rating', 'rating'], ['Review count', 'reviewCount'], ['Phone', 'phone'],
  ['Website', 'website'], ['Opening hours', 'hours'], ['Photo URL', 'photoUrl'], ['Place ID', 'placeId'], ['Published', 'published'],
  ['My Google rating', 'myGoogleRating'], ['My Google review', 'myGoogleReview'], ['My Google review date', 'myGoogleReviewDate'],
  ['Google Maps Search URL', 'mapsSearch'], ['PlacesVault details', 'details'],
];

function csvCell(value) {
  if (typeof value === 'number') return String(value);
  let cell = textValue(value);
  if (csvProtectedStart.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

export function exportCsv(places) {
  const rows = [csvColumns.map(([header]) => csvCell(header)).join(',')];
  for (const place of places) {
    rows.push(csvColumns.map(([, field]) => {
      if (field === 'mapsSearch') return csvCell(directMapLink(place) ? '' : googleLink(place));
      if (field === 'mapsUrl') return csvCell(directMapLink(place) || mapsLink(place.mapsUrl));
      if (field === 'website') return csvCell(place.website || (!mapsLink(place.mapsUrl) ? safeLink(place.mapsUrl) : ''));
      if (field === 'sourceNotes') return csvCell(place.sourceNotes.map(note => note.list ? `${note.list}: ${note.text}` : note.text).join('\n'));
      if (field === 'details') return csvCell(JSON.stringify({
        version: 1, lists: place.lists, tags: place.tags, sourceNotes: place.sourceNotes, personalTags: place.personalTags,
        categoryNew: place.categoryNew, categorySuggestionDismissed: place.categorySuggestionDismissed,
        categoryLabelSource: place.categoryLabelSource, originalSourceCategory: place.originalSourceCategory, categoryReview: place.categoryReview,
      }));
      if (field === 'rating') return csvCell(ratingValue(place.rating) ?? place.rating);
      if (field === 'reviewCount') return csvCell(reviewCountValue(place.reviewCount) ?? place.reviewCount);
      if (field === 'myGoogleRating') return csvCell(place.myReview?.rating);
      if (field === 'myGoogleReview') return csvCell(place.myReview?.text);
      if (field === 'myGoogleReviewDate') return csvCell(place.myReview?.date);
      const value = place[field];
      return csvCell(Array.isArray(value) ? value.join(' | ') : value);
    }).join(','));
  }
  return `\ufeff${rows.join('\r\n')}\r\n`;
}

export function exportGeoJson(places) {
  const features = places.filter(hasCoordinates).map(place => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [place.longitude, place.latitude] },
    properties: {
      name: place.name, address: place.address, city: place.city, region: place.region, country: place.country,
      mapsUrl: directMapLink(place) || mapsLink(place.mapsUrl), lists: place.lists, category: place.category, note: place.note, sourceNotes: place.sourceNotes,
      tags: place.tags, sourceCategory: place.sourceCategory, rating: ratingValue(place.rating), reviewCount: reviewCountValue(place.reviewCount),
      categoryLabelSource: place.categoryLabelSource, originalSourceCategory: place.originalSourceCategory, categoryReview: place.categoryReview,
      personalTags: place.personalTags, visitStatus: place.visitStatus, sourceStatus: place.sourceStatus,
      categoryNew: place.categoryNew, categorySuggestionDismissed: place.categorySuggestionDismissed,
      myReview: place.myReview, phone: place.phone, hours: place.hours, photoUrl: place.photoUrl,
      website: place.website || (!mapsLink(place.mapsUrl) ? safeLink(place.mapsUrl) : ''),
      placeId: place.placeId, published: place.published,
    },
  }));
  return { type: 'FeatureCollection', features };
}

export function hasCoordinates(place) {
  return Number.isFinite(place?.latitude) && Number.isFinite(place?.longitude) &&
    Math.abs(place.latitude) <= 90 && Math.abs(place.longitude) <= 180;
}

export function distanceInKilometers(origin, place) {
  if (!hasCoordinates(origin) || !hasCoordinates(place)) return null;
  const radians = Math.PI / 180;
  const latitude = (place.latitude - origin.latitude) * radians;
  const longitude = (place.longitude - origin.longitude) * radians;
  const haversine = Math.sin(latitude / 2) ** 2 + Math.cos(origin.latitude * radians) *
    Math.cos(place.latitude * radians) * Math.sin(longitude / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

const xmlText = value => textValue(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function exportGpx(places) {
  const points = places.filter(hasCoordinates).map(place => {
    const latitude = place.latitude.toFixed(12);
    const roundedLongitude = place.longitude.toFixed(12);
    const longitude = Number(roundedLongitude) === 180 ? '-180' : roundedLongitude;
    const name = `<name>${xmlText(place.name)}</name>`;
    const address = place.address ? `<desc>${xmlText(place.address)}</desc>` : '';
    const directLink = directMapLink(place);
    const link = directLink ? msg`<link href="${xmlText(directLink)}"><text>Google Haritalar</text></link>` : '';
    const category = place.category || place.sourceCategory;
    const type = category ? `<type>${xmlText(category)}</type>` : '';
    return `  <wpt lat="${latitude}" lon="${longitude}">${name}${address}${link}${type}</wpt>`;
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="PlacesVault" xmlns="http://www.topografix.com/GPX/1/1">',
    ...points, '</gpx>', ''].join('\n');
}

// Fixed notation keeps tiny coordinates out of exponent form, which map apps cannot read.
const plainNumber = value => value.toFixed(12).replace(/\.?0+$/, '');

export function appleMapsLink(place) {
  if (!hasCoordinates(place)) return '';
  return `https://maps.apple.com/?ll=${plainNumber(place.latitude)},${plainNumber(place.longitude)}&q=${encodeURIComponent(place.name)}`;
}

// Google My Maps makes each folder a layer and drops every folder after the tenth.
const kmlFolderLimit = 10;

export function exportKml(places, title = 'PlacesVault') {
  const groups = new Map();
  for (const place of places.filter(hasCoordinates)) groups.set(place.category, [...groups.get(place.category) || [], place]);
  // Categories go in name order with places that have none last. Past the limit,
  // the largest categories keep their own folder and the rest share the last one.
  const names = [...groups.keys()].sort((left, right) => !left - !right || left.localeCompare(right, uiLocale));
  const kept = names.length <= kmlFolderLimit ? names :
    [...names].sort((left, right) => groups.get(right).length - groups.get(left).length).slice(0, kmlFolderLimit - 1);
  const folders = names.filter(name => kept.includes(name)).map(name => [name || msg('Kategorisiz'), groups.get(name), false]);
  const rest = names.filter(name => !kept.includes(name));
  if (rest.length) folders.push([msg('Diğer kategoriler'), rest.flatMap(name => groups.get(name)), true]);
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '<Document>', `  <name>${xmlText(title)}</name>`];
  for (const [name, members, mixed] of folders) {
    lines.push('  <Folder>', `    <name>${xmlText(name)}</name>`);
    for (const place of members) {
      const description = [
        mixed ? msg`Kategori: ${place.category || msg('Kategorisiz')}` : '',
        place.address || uniqueLabels([place.city, place.region, place.country]).join(', '),
        ...uniqueLabels([place.note, ...place.sourceNotes.map(note => note.text)]),
        msg`Google Haritalar: ${mapTarget(place).url}`, msg`Apple Haritalar: ${appleMapsLink(place)}`,
      ].filter(Boolean).join('\n');
      lines.push(`    <Placemark><name>${xmlText(place.name)}</name><description>${xmlText(description)}</description>` +
        `<Point><coordinates>${plainNumber(place.longitude)},${plainNumber(place.latitude)}</coordinates></Point></Placemark>`);
    }
    lines.push('  </Folder>');
  }
  return [...lines, '</Document>', '</kml>', ''].join('\n');
}
