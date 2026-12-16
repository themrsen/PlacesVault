import { msg, uiLocale } from './i18n.mjs';
// Categorizing with the person's own AI assistant, by copy and paste. The archive writes a prompt with only each
// place's name, Google type, city and country, the person pastes it into the assistant they use, and pastes the
// answer back. Nothing is sent from here: the archive only reads the answer, and the preview decides what is applied.
import { builtInCategories } from './categorize.mjs';
import { countryLabel, placeCity, placeCountry } from './location.mjs';
import { droppedPin, fold, uniqueLabels } from './places.mjs';

// Few enough places that any assistant answers a part in full.
export const aiPartSize = 150;
const nameLimit = 60;
const codeLetters = 'abcdefghijkmnpqrstuvwxyz23456789';

const shortest = 5;

function hashOf(text) {
  let hash = 0x811c9dc5;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 0x01000193) >>> 0;
  return hash;
}

// Spreads every bit of a hash over its low bits (MurmurHash3's finalizer), so the two halves of a code vary apart.
function mixed(hash) {
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35) >>> 0;
  return (hash ^ (hash >>> 16)) >>> 0;
}

const letters = hash => Array.from({ length: 6 }, (_, index) => codeLetters[(hash >>> (5 * index)) & 31]).join('');

// Twelve letters that depend on the id alone. The first five are the code 0.18.0 gave a place no other place shared.
const fullCode = id => letters(hashOf(`0:${id}`)) + letters(mixed(hashOf(`1:${id}`)));

// A code for every place: the shortest start of its twelve letters, five or more, that no other place's letters begin
// with. A code is read back as the one place whose letters begin with it, so it does not depend on which other places
// there are: an answer to any part, or to a prompt copied before places were added or deleted, finds the place it was
// written for, and the code of a deleted place, or one a new place now shares, finds none rather than the wrong one.
export function placeCodes(places) {
  const full = new Map(places.map(({ id }) => [id, fullCode(id)]));
  const sharing = new Map();
  for (const [id, code] of full) sharing.set(code.slice(0, shortest), [...(sharing.get(code.slice(0, shortest)) || []), id]);
  const owners = code => (sharing.get(code.slice(0, shortest)) || []).filter(id => full.get(id).startsWith(code));
  const byId = new Map();
  for (const [id, code] of full) {
    let length = shortest;
    while (length < code.length && owners(code.slice(0, length)).length > 1) length += 1;
    byId.set(id, code.slice(0, length));
  }
  const find = code => {
    const found = owners(code);
    return found.length === 1 ? found[0] : undefined;
  };
  return { byId, find };
}

// A dropped pin or a name made of coordinates tells an assistant nothing about the place.
const coordinateName = /\d\s*°|^\s*[-+]?\d{1,3}[.,]\d+\s*[,;]\s*[-+]?\d{1,3}[.,]\d+\s*$/;
const nameless = place => droppedPin(place) || coordinateName.test(place.name);

export function aiCandidates(vault, scope) {
  return vault.places.filter(place => (scope === 'all' || !place.category) && !nameless(place));
}

// A category name without its plural ending, so "Kafe" and "Kafeler" read as one.
const stem = name => fold(name).replace(/(?<=.{3})l[ae]r$/, '');

// The person's categories first, then the built-in ones they have under no name of their own: someone with
// "Müzeler" or "Kafe" is not offered "Müzeler ve Sanat" or "Kafeler" beside it.
export function aiCategoryNames(vault) {
  const own = new Set(vault.categories.map(fold));
  const stems = new Set(vault.categories.map(stem));
  const builtIn = builtInCategories.filter(({ name, legacyName }) => !own.has(fold(name)) && !own.has(fold(legacyName)) &&
    !stems.has(stem(name.split(' ')[0])));
  return uniqueLabels([...vault.categories, ...builtIn.map(({ name, legacyName }) => uiLocale === 'tr' ? name : legacyName)]);
}

const cell = value => String(value || '').replace(/[|\r\n\t]+/g, ' / ').replace(/\s+/g, ' ').trim() || '-';

export function aiPromptParts(vault, scope) {
  const places = aiCandidates(vault, scope);
  const { byId } = placeCodes(vault.places);
  const count = Math.max(1, Math.ceil(places.length / aiPartSize));
  const size = Math.ceil(places.length / count);
  const categories = aiCategoryNames(vault).join('; ');
  const all = scope === 'all';
  const parts = Array.from({ length: count }, (_, index) => {
    const slice = places.slice(index * size, (index + 1) * size);
    const lines = slice.map(place => [byId.get(place.id), place.name, place.sourceCategory,
      [placeCity(place), countryLabel(placeCountry(place), uiLocale)].filter(Boolean).join(', '), ...(all ? [place.category] : [])].map(cell).join(' | '));
    return [
      msg('Aşağıdaki yerleri kategorilere ayırmama yardım et.'),
      ...(count > 1 ? [msg`Bu, ${count} bölümün ${index + 1}. bölümü; yalnız bu bölümdeki yerleri cevapla.`] : []),
      '',
      msg('Kurallar:'),
      msg`1. Her yere tek bir kategori ver. Önce şu kategorileri kullan: ${categories}.`,
      msg('2. Hiçbiri uymuyorsa birkaç yeri birlikte toplayan kısa, genel bir Türkçe kategori adı yaz (örneğin "Müzeler", "Plajlar"). Tek bir yer için yeni kategori açma.'),
      ...(all ? [msg('3. Şu anki kategori doğruysa aynısını yaz, yanlışsa doğrusunu yaz.')] : []),
      msg`${all ? 4 : 3}. Yeri tanımıyor ya da emin değilsen kategori yerine ? yaz.`,
      msg`${all ? 5 : 4}. Kodları olduğu gibi kullan. Açıklama, başlık ya da tablo ekleme.`,
      '',
      msg('Cevabı yalnızca şu biçimde ver, her satıra bir yer:'),
      msg('kod | kategori'),
      '',
      msg`Yerler (kod | ad | Google türü | şehir, ülke${all ? msg(' | şu anki kategori') : ''}):`,
      ...lines,
    ].join('\n');
  });
  return { places, parts };
}

const unsureWords = new Set(['?', 'kategorisiz', 'bilinmiyor', 'bilmiyorum', 'emin degilim', 'yok', 'diger', 'unknown',
  'uncategorized', 'none', 'n/a', 'other', '-'].map(fold));

// The answer's spelling of a category, matched to one the person has or to a built-in one, whichever way it is written:
// "kafeler", "Kafe" and "☕ Kafeler" are all Kafeler.
function categoryName(answer, vault) {
  const own = new Map(vault.categories.map(name => [fold(name), name]));
  const stems = new Map(vault.categories.map(name => [stem(name), name]));
  const rule = builtInCategories.find(({ name, legacyName }) => [name, legacyName].some(label => fold(label) === fold(answer)));
  const ruleName = rule && (own.get(fold(rule.name)) || own.get(fold(rule.legacyName)) || (uiLocale === 'tr' ? rule.name : rule.legacyName));
  const name = own.get(fold(answer)) || ruleName || stems.get(stem(answer)) || answer;
  return name.charAt(0).toLocaleUpperCase(uiLocale) + name.slice(1);
}

const cleanName = value => value.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
  .replace(/^[\s"'“”‘’«»*_`]+|[\s"'“”‘’«»*_`.;,]+$/gu, '').replace(/\s+/g, ' ').slice(0, nameLimit).trim();

// The answer as pairs of code and category, from lines ("abc23 | Kafeler", Markdown tables, lists, "abc23: Kafeler")
// or JSON. Lines without a code (greetings, headings, a repeated format line) are passed over.
function answerPairs(text) {
  const body = text.replace(/```[a-z]*\s*/gi, '').trim();
  if (/^[[{]/.test(body)) {
    try {
      const data = JSON.parse(body);
      const entries = Array.isArray(data) ? data : Object.entries(data);
      return entries.map(entry => Array.isArray(entry) ? entry :
        [entry?.kod ?? entry?.code ?? entry?.id, entry?.kategori ?? entry?.category]).map(pair => pair.map(value => String(value ?? '')));
    } catch { /* Not JSON after all: read it line by line. */ }
  }
  return body.split(/\r?\n/).map(line => {
    const plain = line.replace(/^\s*(?:[-*•+]|\d{1,4}[.)])\s+/, '').replace(/\*\*|__|`/g, '');
    const cells = (plain.includes('|') ? plain.split('|') : plain.includes('\t') ? plain.split('\t') :
      plain.split(/\s*(?:=>|->|→|:|=|\s[-–—]\s)\s*/)).map(value => value.trim()).filter(Boolean);
    return cells.length < 2 ? null : [cells[0], cells.at(-1)];
  }).filter(Boolean);
}

export function readAiAnswer(text, vault) {
  const { find } = placeCodes(vault.places);
  const answers = new Map();
  let unknown = 0;
  let unsure = 0;
  let repeated = 0;
  for (const [rawCode, rawName] of answerPairs(String(text || ''))) {
    const code = rawCode.toLowerCase().replace(/[^a-z0-9]/g, '');
    const id = find(code);
    if (!id) {
      // Only something shaped like a code counts as one the archive does not have.
      if (/^[a-z2-9]{5,12}$/.test(code) && /\d/.test(code)) unknown += 1;
      continue;
    }
    const name = cleanName(rawName);
    if (!name || unsureWords.has(fold(name))) {
      if (!answers.has(id)) unsure += 1;
      continue;
    }
    const category = categoryName(name, vault);
    if (answers.has(id)) {
      if (fold(answers.get(id)) !== fold(category)) repeated += 1;
      continue;
    }
    answers.set(id, category);
  }
  return { answers, unknown, unsure, repeated };
}

// The preview's rows: uncategorized places by the category the answer gives them, and apart from them the places
// whose category the answer would change. Places the answer leaves in their own category are only counted.
export function aiPlan(vault, answers) {
  const known = new Set(vault.categories.map(fold));
  const groups = new Map();
  const changes = new Map();
  const from = new Map();
  let same = 0;
  for (const place of vault.places) {
    const name = answers.get(place.id);
    if (!name) continue;
    if (place.category && fold(place.category) === fold(name)) {
      same += 1;
      continue;
    }
    from.set(place.id, place.category || '');
    const rows = place.category ? changes : groups;
    const key = fold(name);
    if (!rows.has(key)) rows.set(key, { key, name, isNew: !known.has(key), places: [] });
    rows.get(key).places.push(place);
  }
  const order = (left, right) => right.places.length - left.places.length || left.name.localeCompare(right.name, uiLocale);
  return { groups: [...groups.values()].sort(order), changes: [...changes.values()].sort(order), from, same };
}

// Applies the chosen categories. A place whose category changed since the preview was made is left as the person set it.
export function applyAiAnswers(vault, assignments, from) {
  const existing = new Map(vault.categories.map(name => [fold(name), name]));
  const applied = new Map();
  const previous = new Map();
  const places = vault.places.map(place => {
    const chosen = String(assignments.get(place.id) || '').trim();
    if (!chosen || !from.has(place.id) || fold(place.category) !== fold(from.get(place.id))) return place;
    const category = existing.get(fold(chosen)) || chosen;
    applied.set(place.id, category);
    previous.set(place.id, { category: place.category || '', dismissed: Boolean(place.categorySuggestionDismissed), categoryNew: place.categoryNew,
      ...(place.categoryReview ? { categoryReview: place.categoryReview } : {}) });
    const updated = { ...place, category };
    delete updated.categoryNew;
    delete updated.categoryReview;
    delete updated.categorySuggestionDismissed;
    return updated;
  });
  if (!applied.size) return { vault, applied, created: [], previous };
  const created = uniqueLabels([...applied.values()].filter(name => !existing.has(fold(name))));
  return { vault: { ...vault, places, categories: uniqueLabels([...vault.categories, ...created]) }, applied, created, previous };
}

// Takes the answer back: places still in the category it gave return to the one they had, and its new categories go if empty.
export function undoAiAnswers(vault, { applied, created, previous }) {
  const places = vault.places.map(place => {
    if (!applied.has(place.id) || fold(place.category) !== fold(applied.get(place.id))) return place;
    const before = previous.get(place.id);
    const restored = { ...place, category: before.category };
    if (before.dismissed) restored.categorySuggestionDismissed = true;
    if (before.categoryReview) restored.categoryReview = before.categoryReview;
    if (before.categoryNew) restored.categoryNew = before.categoryNew;
    return restored;
  });
  const used = new Set(places.map(place => fold(place.category)));
  const removable = new Set(created.map(fold).filter(name => !used.has(name)));
  return { ...vault, places, categories: vault.categories.filter(name => !removable.has(fold(name))) };
}
