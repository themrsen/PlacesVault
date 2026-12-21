import { msg, uiLocale, mountLanguage, followLanguage } from './i18n.mjs';
import { appleMapsLink, categoryIconValue, compatiblePlaceKeys, deletedPlaces, directMapLink, distanceInKilometers, emptyVault, exportCsv, exportGeoJson, exportGpx, exportKml, fold, googlePlaceKeys, hasCoordinates, makePlace, mapsLink, mapTarget, matchesSearch, mergeImport, parseCsv, parseJson, parseRatingLine, personalTagsValue, placeGapFields, ratingValue, reviewCountValue, safeLink, sourceStatusLabels, uniqueLabels, visitStatusLabels, visitStatusValue } from './places.mjs';
import { sourceSubtype } from './subtypes.mjs';
import { tagSuggestions, categoryAliases, builtInCategories, applyCategoryPlan, categoryEmoji, categoryPlan, clearCategory, guessCount, planCount, setManualCategory, undoCategoryPlan } from './categorize.mjs';
import { backupAge, backupContent, backupFileName, backupFolder, backupState, recordBackup, replaceWithBackup, setAutoBackup } from './backup.mjs';
import { deletePlaces, forgetDeletion, restoreDeleted, restorePlaces } from './deleted.mjs';
import { duplicateGroups, mergeDuplicates, restoreDuplicates } from './duplicates.mjs';
import { quickAddHash, quickAddPrefix } from './quick-add.mjs';
import { readFiles } from './files.mjs';
import { fileImportInfo, historyHash, importStatus, recordImport } from './history.mjs';
import { openVault, vaultChanges } from './storage.mjs';
import { planTakeout } from './takeout.mjs';
import { placeCity, placeCountry, countryLabel } from './location.mjs';
import { aiCandidates, aiPlan, aiPromptParts, applyAiAnswers, readAiAnswer, undoAiAnswers } from './ai-categorize.mjs';
import { areaText, areaValue, inMapArea, loadMapLibrary, mapPoints, openPlaceMap } from './map-view.mjs';
import { discoveryCatalog, discoveryCandidates, discoveryChoices, discoveryPair, discoveryStats } from './discover.mjs';
import { calendarPlan, localPlanTime, parsePlanTime, placeShareUrl, planQr, walkShareUrl } from './plan.mjs';

const $ = id => document.getElementById(id);
const node = (tag, className = '', value = '') => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value) element.textContent = value;
  return element;
};
const numberFormat = new Intl.NumberFormat(uiLocale);
const historyDateFormat = new Intl.DateTimeFormat(uiLocale, { dateStyle: 'medium', timeStyle: 'short' });
const collator = new Intl.Collator(uiLocale, { numeric: true, sensitivity: 'base' });
const pageSize = 24;
const svgNamespace = 'http://www.w3.org/2000/svg';

function icon(name) {
  const svg = document.createElementNS(svgNamespace, 'svg');
  const use = document.createElementNS(svgNamespace, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

const state = {
  vault: emptyVault(), demo: null, view: { type: 'all', name: '' }, query: '', countries: [], cities: [],
  minimumRating: '', minimumReviews: '', completeness: '', personalTag: '', visitFilter: '', reviewedOnly: false, sort: 'name', page: 0,
  selected: new Set(), results: [], importBusy: false, writing: false, editing: null, categoryMode: null, categoryTarget: '', listTarget: '', newOnly: false, mapMode: false,
  // The box chosen on the map with "Bu alanda ara"; the list and the map then hold only the places inside it.
  area: null,
};
let storage;
let takeoutDraft;
let exportDraft;
let importController;
let undoDeletion;
let quickAddToken;
let suggestionDraft;
let categorizeScope;
let undoCategorize;
let undoList;
let duplicateDraft;
let undoMerge;
let restoreDraft;
let planDraft;
let openedSection = null;
const duplicateCache = { places: null, groups: [] };
const gapCache = { places: null, gaps: [], incomplete: 0 };
const planCache = { places: null, categories: null, plan: null };
// How many places an AI assistant could be asked about, counted again only when the places change.
const aiCache = { places: null, uncategorized: 0, all: 0 };
const aiState = { scope: 'uncategorized', parts: [] };
let changes;
// The sidebar remembers a folded "Kaynak listeler" section between visits.
const listsCollapsedKey = 'placesvault:lists-collapsed';
let listsCollapsed = false;
let categoriesExpanded = false;
const compactCategoryCount = 8;
// The filter panel stays as the person left it; a view that opens with filters on shows them.
const filtersOpenKey = 'placesvault:filters-open';
let filtersOpen = false;
// Dialogs reached from another dialog offer the way back to it, by the dialog's id.
const dialogReturns = new Map();
// Icons offered for a category, after the automatic one the archive picks from the name.
const categoryIconChoices = ['🍽️', '☕', '🥐', '🍰', '🍷', '🍸', '🍺', '🍕', '🍣', '🍔', '🏛️', '🖼️', '🎭', '🎵', '⛪', '🏰',
  '🌳', '🏖️', '⛰️', '🏞️', '🛍️', '📚', '🏨', '✈️', '🚆', '🏟️', '💆', '🏋️', '❤️', '⭐', '📍', '🎉'];
// Category pages show a place's details in columns of these widths. A column the person hides stays hidden on later
// visits until they show it again.
const placeColumns = [
  { key: 'rating', label: msg('Puan'), width: 64 },
  { key: 'reviews', label: msg('Yorum sayısı'), width: 80 },
  { key: 'visit', label: msg('Ziyaret durumu'), width: 112 },
  { key: 'tags', label: msg('Kişisel etiketler'), width: 140 },
  { key: 'type', label: msg('Google kategorisi'), width: 160 },
];
// The select box, the map links and enough room for a place's name.
const tableBaseWidth = 300;
const hiddenColumnsKey = 'placesvault:hidden-columns';
let hiddenColumns = new Set();
// The map fetches nothing until the person agrees, and the agreement is kept in this browser until they take it back.
// `shown` notes whether the map was on screen at the last render, because a map that was hidden measures its box again.
const mapConsentKey = 'placesvault:map-consent';
// `moved` is the area the person last moved the map to, offered by the "Bu alanda ara" button until it is used.
const mapState = { consent: false, library: null, view: null, opening: false, failed: false, shown: false, moved: null };
// Recently offered place IDs keep suggestions varied across visits. Demo choices never enter the real history.
const discoveryHistoryKey = 'placesvault:recent-suggestions';
const discovery = { area: null, interest: 'all', history: [], demoHistory: [], catalog: null, places: null, batch: null };
let historyLimit = pageSize;
let pushRoute = false;
let readVersion = 0;
const visibleVault = () => state.demo || state.vault;
const categoryLabelCache = new WeakMap();
function categoryLabels() {
  const vault = visibleVault();
  if (!categoryLabelCache.has(vault)) categoryLabelCache.set(vault, categoryAliases(vault, uiLocale));
  return categoryLabelCache.get(vault);
}
const categoryText = name => categoryLabels().display.get(name) || name;
const categoryValue = name => categoryLabels().original.get(fold(name)) || name;
const compareCategory = (a, b) => collator.compare(categoryText(a), categoryText(b));
// The whole archive's category proposals, read again only when its places or categories change.
function archivePlan() {
  const vault = visibleVault();
  if (planCache.places !== vault.places || planCache.categories !== vault.categories) {
    Object.assign(planCache, { places: vault.places, categories: vault.categories, plan: categoryPlan(vault, undefined, uiLocale) });
  }
  return planCache.plan;
}
const suggestedCount = () => planCount(archivePlan()) + guessCount(archivePlan());
function aiCounts() {
  const vault = visibleVault();
  if (aiCache.places !== vault.places) {
    Object.assign(aiCache, { places: vault.places, uncategorized: aiCandidates(vault, 'uncategorized').length, all: aiCandidates(vault, 'all').length });
  }
  return aiCache;
}
// Missing details change only with the places, so switching views doesn't count them again.
// Checking links is the slow part: a few hundred milliseconds for thousands of places.
function placeGaps(places) {
  if (gapCache.places !== places) {
    const counts = new Map(Object.keys(placeGapFields).map(key => [key, 0]));
    let incomplete = 0;
    for (const place of places) {
      const missing = Object.entries(placeGapFields).filter(([, field]) => field.missing(place));
      for (const [key] of missing) counts.set(key, counts.get(key) + 1);
      incomplete += Number(missing.length > 0);
    }
    Object.assign(gapCache, { places, gaps: [...counts].filter(([, count]) => count), incomplete });
  }
  return gapCache;
}
function currentDuplicates() {
  const { places } = visibleVault();
  if (duplicateCache.places !== places) Object.assign(duplicateCache, { places, groups: duplicateGroups(places) });
  return duplicateCache.groups;
}
const amount = number => numberFormat.format(number);
const sameLabel = (left, right) => fold(left) === fold(right);
const metricSorts = { rating: place => ratingValue(place.rating), reviews: place => reviewCountValue(place.reviewCount) };
const mapActionLabels = {
  place: msg('Google Haritalar’da aç'), point: msg('Google Haritalar’da konumu göster'), search: msg('Google Haritalar’da ara'),
};
const filterInputs = {
  minimumRating: 'minimum-rating', minimumReviews: 'minimum-reviews', completeness: 'completeness',
  personalTag: 'personal-tag', visitFilter: 'visit-filter',
};

// Filters that take several values at once: a button opens a searchable list of checkboxes with counts.
// The city list only offers cities in the countries chosen.
const multiFilters = {
  countries: { id: 'country', route: 'ulke', value: placeCountry, all: msg('Tüm ülkeler'), several: count => msg`${amount(count)} ülke` },
  cities: {
    id: 'city', route: 'sehir', value: placeCity, within: 'countries',
    all: msg('Tüm şehirler'), several: count => msg`${amount(count)} şehir`,
  },
};
const multiOptions = new Map();
const matchesMulti = (place, field) => !state[field].length || state[field].includes(fold(multiFilters[field].value(place)));

function namedCounts(items) {
  const counts = new Map();
  for (const label of items) {
    if (!label) continue;
    const key = fold(label);
    const entry = counts.get(key) || { name: label, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return counts;
}

function emojiMark(value) {
  const marker = node('span', 'emoji-mark', value);
  marker.setAttribute('aria-hidden', 'true');
  return marker;
}

// A category's icon: the one the person chose, or else one the archive reads from the name.
// Every category gets a mark of its own. An icon chosen by hand is kept; a guessed icon that another category already
// wears, by hand or by an earlier guess, gives way to the first letter of the name. Worked out once per archive.
const iconCache = { vault: null, icons: new Map() };
function categoryIcons() {
  const vault = visibleVault();
  if (iconCache.vault === vault) return iconCache.icons;
  const chosen = vault.categoryIcons || {};
  const taken = new Set(Object.values(chosen));
  const icons = new Map();
  for (const name of vault.categories) {
    const key = fold(name);
    const guess = chosen[key] ? '' : categoryEmoji(name);
    icons.set(key, chosen[key] || (taken.has(guess) ? '' : guess));
    taken.add(guess);
  }
  Object.assign(iconCache, { vault, icons });
  return icons;
}
// A name not yet among the categories, as one being typed, gets what it would get once added.
function categoryIcon(name) {
  const icons = categoryIcons();
  if (icons.has(fold(name))) return icons.get(fold(name));
  const guess = categoryEmoji(name);
  return [...icons.values()].includes(guess) ? '' : guess;
}

function categoryMark(name) {
  const emoji = categoryIcon(name);
  if (emoji) return emojiMark(emoji);
  const marker = node('span', 'monogram', [...name.trim()][0].toLocaleUpperCase(uiLocale));
  marker.setAttribute('aria-hidden', 'true');
  return marker;
}

function navItem(type, name, label, count, glyph, newCount = 0) {
  const button = node('button', 'nav-item');
  button.type = 'button';
  button.dataset.action = 'view';
  button.dataset.view = type;
  button.dataset.name = name;
  button.title = newCount ? msg`${label} · ${amount(newCount)} otomatik kategori` : label;
  if (state.view.type === type && sameLabel(state.view.name, name)) button.setAttribute('aria-current', 'page');
  button.append(type === 'category' ? categoryMark(name) : icon(glyph), node('span', 'nav-text', label));
  if (newCount) {
    const dot = node('span', 'new-dot');
    dot.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-description', msg`${amount(newCount)} otomatik kategori`);
    button.append(dot);
  }
  if (count !== null) button.append(node('span', 'nav-count', amount(count)));
  return button;
}

function renderNavigation(vault) {
  const automatic = vault.places.filter(place => place.categoryNew).length;
  $('primary-nav').replaceChildren(
    navItem('all', '', msg('Tüm yerler'), vault.places.length, 'library'),
    navItem('discover', '', msg('Sana özel'), null, 'sparkle'),
    navItem('uncategorized', '', msg('Kategorisiz'), vault.places.filter(place => !place.category).length, 'tag'),
    ...(automatic ? [navItem('auto', '', msg('Otomatik atananlar'), automatic, 'check')] : []),
  );
  const categories = [...vault.categories].sort(compareCategory);
  const counts = namedCounts(vault.places.map(place => place.category));
  const newCounts = namedCounts(vault.places.filter(place => place.categoryNew).map(place => place.category));
  const toggle = $('category-toggle');
  toggle.hidden = categories.length <= compactCategoryCount;
  toggle.setAttribute('aria-expanded', String(categoriesExpanded));
  toggle.textContent = categoriesExpanded ? msg('Daha az göster') : msg`Tüm kategorileri göster (${amount(categories.length)})`;
  // Keep the familiar alphabetical order. Pin the active category in a compact list.
  let visible = categories;
  if (!toggle.hidden && !categoriesExpanded) {
    const placesTotal = vault.places.length + 1;
    const rank = name => state.view.type === 'category' && sameLabel(name, state.view.name) ?
      placesTotal : counts.get(fold(name))?.count || 0;
    visible = categories.sort((a, b) => rank(b) - rank(a)).slice(0, compactCategoryCount).sort(compareCategory);
  }
  $('category-nav').replaceChildren(...visible.map(name => {
    const key = fold(name);
    return navItem('category', name, categoryText(name), counts.get(key)?.count || 0, 'tag', newCounts.get(key)?.count || 0);
  }));
  if (!categories.length) $('category-nav').append(node('p', 'nav-placeholder', msg('Henüz kategori yok')));
  const lists = Array.from(namedCounts(vault.places.flatMap(place => place.lists)).values());
  lists.sort((left, right) => collator.compare(left.name, right.name));
  $('list-section').hidden = !lists.length;
  $('list-nav').replaceChildren(...lists.map(({ name, count }) => navItem('list', name, name, count, 'list')));
  $('list-nav').hidden = listsCollapsed;
  $('list-toggle').setAttribute('aria-expanded', String(!listsCollapsed));
  updateNavFade();
}

function updateNavFade() {
  const { scrollTop, scrollHeight, clientHeight } = $('navigation');
  const viewport = $('nav-scroll');
  viewport.classList.toggle('has-above', scrollTop > 1);
  viewport.classList.toggle('has-below', scrollHeight - clientHeight - scrollTop > 1);
}

function viewPlaces(places) {
  switch (state.view.type) {
    case 'uncategorized': return places.filter(place => !place.category);
    case 'auto': return places.filter(place => place.categoryNew);
    case 'category': return places.filter(place => sameLabel(state.view.name, place.category));
    case 'list': return places.filter(place => place.lists.some(list => sameLabel(list, state.view.name)));
    case 'unseen': return places.filter(place => state.view.ids.has(place.id));
    case 'nearby': {
      const { originId, radius } = state.view;
      const origin = places.find(place => place.id === originId);
      state.view.distances = new Map();
      return places.filter(place => {
        if (place.id === originId) return false;
        const distance = distanceInKilometers(origin, place);
        if (distance === null || distance > radius) return false;
        state.view.distances.set(place.id, distance);
        return true;
      });
    }
    default: return places;
  }
}

function renderFacet(field, values, placeholder) {
  const id = filterInputs[field];
  const labels = uniqueLabels(values).sort(collator.compare);
  $(`${id}-field`).hidden = !labels.length;
  if (!labels.some(label => sameLabel(label, state[field]))) state[field] = '';
  $(id).replaceChildren(new Option(placeholder, ''), ...labels.map(name => new Option(name, fold(name))));
  $(id).value = state[field];
}

function renderMultiFilter(field, current) {
  const { id, value, within } = multiFilters[field];
  const counts = namedCounts((within ? current.filter(place => matchesMulti(place, within)) : current).map(value));
  $(`${id}-field`).hidden = !counts.size;
  state[field] = state[field].filter(key => counts.has(key));
  // The most common values come first; the search box narrows long lists.
  multiOptions.set(field, [...counts].sort(([, left], [, right]) => right.count - left.count || collator.compare(left.name, right.name)));
  drawMultiOptions(field);
}

const filterLabel = (field, name) => field === 'countries' ? countryLabel(name, uiLocale) : name;

function drawMultiOptions(field) {
  const { id } = multiFilters[field];
  const query = fold($(`${id}-search`).value.trim());
  const shown = multiOptions.get(field).filter(([, { name }]) =>
    fold(name).includes(query) || fold(filterLabel(field, name)).includes(query));
  $(`${id}-options`).replaceChildren(...shown.map(([key, { name, count }]) => {
    const option = node('label', 'multi-option');
    const box = node('input');
    box.type = 'checkbox';
    box.value = key;
    box.dataset.multiFilter = field;
    box.checked = state[field].includes(key);
    option.append(box, node('span', 'multi-name', filterLabel(field, name)), node('span', 'multi-count', amount(count)));
    return option;
  }));
  $(`${id}-empty`).hidden = Boolean(shown.length);
  drawMultiSummary(field);
}

function drawMultiSummary(field) {
  const { id, all, several } = multiFilters[field];
  const chosen = state[field];
  const names = new Map(multiOptions.get(field));
  $(`${id}-summary`).textContent = !chosen.length ? all : chosen.length === 1 ? filterLabel(field, names.get(chosen[0]).name) : several(chosen.length);
}

// A changed choice starts the results over and narrows the lists that depend on it.
function multiChanged(field) {
  state.page = 0;
  state.selected.clear();
  const current = viewPlaces(visibleVault().places);
  for (const [other, { within }] of Object.entries(multiFilters)) if (within === field) renderMultiFilter(other, current);
  renderResults(current);
}

function toggleMulti(field, open = $(`${multiFilters[field].id}-panel`).hidden) {
  const { id } = multiFilters[field];
  $(`${id}-panel`).hidden = !open;
  $(`${id}-toggle`).setAttribute('aria-expanded', String(open));
  if (open) $(`${id}-search`).focus();
}

const activeFilterCount = () => Object.keys(filterInputs).filter(field => state[field] !== '').length + Number(state.reviewedOnly) +
  Object.keys(multiFilters).filter(field => state[field].length).length;

function setFiltersOpen(open, remember = true) {
  filtersOpen = open;
  $('filter-toggle').setAttribute('aria-expanded', String(open));
  $('filter-options').hidden = !open;
  if (!open) for (const field of Object.keys(multiFilters)) toggleMulti(field, false);
  if (!remember) return;
  try { localStorage.setItem(filtersOpenKey, open ? '1' : ''); } catch { /* The panel then starts closed next time. */ }
}

function showReviewValidation(invalid) {
  $('minimum-reviews').setAttribute('aria-invalid', String(invalid));
  $('minimum-reviews-error').hidden = !invalid;
}

function render() {
  const vault = visibleVault();
  if ((state.view.type === 'category' && !vault.categories.some(name => sameLabel(name, state.view.name))) ||
    (state.view.type === 'list' && !vault.places.some(place => place.lists.some(list => sameLabel(list, state.view.name)))) ||
    (state.view.type === 'auto' && !vault.places.some(place => place.categoryNew)) ||
    (state.view.type === 'nearby' && !hasCoordinates(vault.places.find(place => place.id === state.view.originId)))) resetView();
  const current = viewPlaces(vault.places);
  const onHome = state.view.type === 'all';
  const discovering = state.view.type === 'discover';
  const nearby = state.view.type === 'nearby';
  const empty = onHome && !vault.places.length;
  $('welcome').hidden = !empty;
  $('collection').hidden = empty || discovering;
  $('discover').hidden = !discovering;
  renderHealth(vault);
  $('import-places').hidden = empty || discovering;
  $('export-places').hidden = discovering || (empty && !vault.categories.length && !vault.importHistory?.length);
  $('page-actions').hidden = $('import-places').hidden && $('export-places').hidden;
  // Views reached from a place or an import result lead back to the whole archive from above the title.
  $('breadcrumb').hidden = !['nearby', 'unseen'].includes(state.view.type);
  $('edit-category').hidden = state.view.type !== 'category';
  $('remove-list').hidden = state.view.type !== 'list';
  $('demo-banner').hidden = !state.demo;
  $('view-title').textContent = onHome ? msg('Tüm yerler') : { uncategorized: msg('Kategorisiz'), auto: msg('Otomatik atananlar'), discover: msg('Sana özel') }[state.view.type] || (state.view.type === 'category' ? categoryText(state.view.name) : state.view.name);
  const inCategory = state.view.type === 'category';
  $('view-mark').replaceChildren(...(inCategory ? [categoryMark(state.view.name)] : []));
  $('view-mark').hidden = !inCategory;
  $('category-column').hidden = inCategory || state.view.type === 'uncategorized';
  renderColumns();
  $('view-caption').textContent = discovering ? msg('Kaydettiğin yerlerden yeni planlar oluştur.') : empty ? msg('Google Haritalar’da kaydettiğin yerlerin kişisel arşivi.') :
    nearby ? msg`${amount(current.length)} yer · kuş uçuşu en çok ${amount(state.view.radius)} km` : msg`${amount(current.length)} yer`;
  $('nearby-controls').hidden = !nearby;
  $('nearby-match').hidden = true;
  if (nearby) {
    const pair = discoveryPair(catalogFor(vault).entries, 'all', [], state.view.originId);
    if (pair) {
      renderDiscoveryPair(pair, 'nearby-match-content');
      $('nearby-match').hidden = false;
    }
  }
  $('sort-distance').hidden = !nearby;
  $('sort-distance').disabled = !nearby;
  if (nearby) for (const radio of $('nearby-radius').querySelectorAll('input')) radio.checked = Number(radio.value) === state.view.radius;
  else if (state.sort === 'distance') state.sort = 'name';
  $('sort').value = state.sort;
  const categoryNewCount = ['category', 'auto'].includes(state.view.type) ? current.filter(place => place.categoryNew).length : 0;
  $('category-activity').hidden = !categoryNewCount;
  $('category-new-count').textContent = msg`${amount(categoryNewCount)} yer otomatik kategorilendi`;
  $('show-new-only-field').hidden = state.view.type === 'auto';
  if (!categoryNewCount) state.newOnly = false;
  $('show-new-only').checked = state.newOnly;
  // The Kategorisiz page carries the ways to sort it: the rules' preview when it has something, and an AI assistant.
  const sorting = state.view.type === 'uncategorized' && current.length > 0;
  const suggested = sorting ? suggestedCount() : 0;
  $('categorize-bar').hidden = !sorting;
  $('categorize-bar-text').textContent = suggested ? msg`${amount(suggested)} yer için kategori önerisi hazır.` :
    msg('Şu an kurallarla önerilecek kategori yok.');
  $('categorize-page').disabled = !suggested;
  $('categorize-ai').hidden = !aiCounts().uncategorized;
  renderBackupStatus();
  renderNavigation(vault);
  if (discovering) {
    state.results = vault.places;
    state.selected.clear();
    renderMap();
    renderDiscovery(vault);
    syncLocation();
    return;
  }
  for (const field of Object.keys(multiFilters)) renderMultiFilter(field, current);
  renderFacet('personalTag', current.flatMap(place => place.personalTags || []), msg('Tüm kişisel etiketler'));
  $('minimum-rating-field').hidden = !current.some(place => ratingValue(place.rating) !== null);
  $('minimum-reviews-field').hidden = !current.some(place => reviewCountValue(place.reviewCount) !== null);
  $('reviewed-field').hidden = !current.some(place => place.myReview);
  if ($('reviewed-field').hidden) state.reviewedOnly = false;
  $('reviewed-only').checked = state.reviewedOnly;
  $('completeness-field').hidden = !current.length;
  $('source-status-options').hidden = !current.some(place => place.sourceStatus && place.sourceStatus !== 'operational');
  $('visit-filter-field').hidden = !current.some(place => visitStatusValue(place.visitStatus));
  if ($('visit-filter-field').hidden) state.visitFilter = '';
  $('visit-filter').value = state.visitFilter;
  for (const field of ['minimumRating', 'minimumReviews']) {
    const id = filterInputs[field];
    if ($(`${id}-field`).hidden) state[field] = '';
    $(id).value = state[field];
  }
  showReviewValidation(false);
  renderResults(current);
}

function discoveryAreaName(area) {
  return uniqueLabels([area.city || msg('Şehir belirtilmemiş'), countryLabel(area.country, uiLocale)]).join(', ');
}

function discoverButton(text, action, first, second = '') {
  const button = node('button', 'button small secondary', text);
  button.type = 'button';
  button.dataset.action = action;
  button.dataset.id = first;
  if (second) button.dataset.second = second;
  return button;
}

function discoverLink(url, text) {
  const link = node('a', 'button small quiet', text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(icon('external'));
  return link;
}

function discoverName(place) {
  const button = node('button', 'discover-name', place.name);
  button.type = 'button';
  button.dataset.action = 'edit-place';
  button.dataset.id = place.id;
  const heading = node('h3');
  heading.append(button);
  return heading;
}

function discoverMeta(entry) {
  const { place } = entry;
  const meta = node('div', 'discover-meta');
  if (place.category) meta.append(categoryMark(place.category), node('span', '', categoryText(place.category)));
  else meta.append(node('span', '', msg('Kategorisiz')));
  const where = discoveryAreaName(entry);
  const rating = ratingValue(place.rating);
  meta.append(node('span', '', where));
  if (rating !== null) meta.append(node('span', '', `★ ${amount(rating)}`));
  return meta;
}

const discoverRoles = {
  favorite: msg('Senin için'), rediscover: msg('Yeniden keşfet'), another: msg('Bir seçenek daha'), surprise: msg('Sürpriz'),
};

function discoveryReason(place, role) {
  const date = place.savedAt && place.savedAt <= Date.now() ? dayFormat.format(place.savedAt) : '';
  if (role === 'rediscover') return msg`${date} tarihinde kaydettin.`;
  if (place.visitStatus === 'planned') return msg('Ziyaret için planladığın yer.');
  if (place.lists.length > 1) return msg`${amount(place.lists.length)} farklı listende kayıtlı.`;
  return date ? msg`${date} tarihinde kaydettin.` : msg('Arşivinde kayıtlı.');
}

function discoverCard({ entry, role }) {
  const { place } = entry;
  const card = node('article', 'discover-card');
  const label = node('div', 'discover-role');
  label.append(icon(role === 'rediscover' ? 'history' : 'sparkle'), node('span', '', discoverRoles[role]));
  const actions = node('div', 'discover-actions');
  const target = mapTarget(place);
  actions.append(discoverButton(msg('Planla ve paylaş'), 'open-plan', place.id),
    discoverLink(target.url, mapActionLabels[target.kind]));
  card.append(label, discoverName(place), discoverMeta(entry), node('p', 'discover-reason', discoveryReason(place, role)), actions);
  return card;
}

function renderDiscoveryPair(pair, container = 'discover-pair') {
  const panel = $(container);
  if (!pair) {
    panel.replaceChildren(node('p', 'empty-state', msg('Bu seçimde birbirine yakın uygun iki kayıt bulunamadı. Bölgeyi veya etkinliği değiştirebilirsin.')));
    return;
  }
  const { first, second, distance } = pair;
  const card = node('div', 'discover-pair');
  const stops = node('div', 'discover-stops');
  const stop = entry => {
    const item = node('div', 'discover-stop');
    item.append(discoverName(entry.place), discoverMeta(entry));
    return item;
  };
  const gap = node('div', 'discover-distance');
  gap.append(icon('arrow'), node('strong', '', msg`${amount(Math.round(distance * 1000))} m`),
    node('span', '', msg('kuş uçuşu')));
  stops.append(stop(first), gap, stop(second));
  const actions = node('div', 'discover-actions');
  actions.append(discoverButton(msg('Planla ve paylaş'), 'open-plan', first.place.id, second.place.id),
    discoverLink(walkShareUrl(first.place, second.place), msg('Yürüyüş rotasını aç')));
  card.append(stops, actions);
  panel.replaceChildren(card);
}

function renderDiscoveryStats(entries, areaName) {
  const summary = discoveryStats(entries);
  const stat = ([label, value]) => {
    const item = node('div', 'discover-stat');
    item.append(node('dt', '', label), node('dd', '', amount(value)));
    return item;
  };
  $('discover-stats-region').textContent = areaName;
  $('discover-stats').replaceChildren(...[
    [msg('Kayıtlı yer'), summary.total], [msg('Son 30 günde kaydedilen'), summary.recent],
    [msg('90 gün ve daha eski'), summary.older], [msg('Ziyaret edildi'), summary.visited],
  ].map(stat));
  $('discover-dates').textContent = msg`Önceki 30 günde ${amount(summary.previous)} yer kaydettin. ${amount(summary.unknown)} yerin kayıt tarihi bilinmiyor.`;
  $('discover-categories').hidden = !summary.categories.length;
  $('discover-category-list').replaceChildren(...summary.categories.map(([category, count]) => {
    const row = node('li');
    const label = categoryText(category);
    const meter = node('meter');
    meter.max = summary.total;
    meter.value = count;
    meter.setAttribute('aria-label', label);
    row.append(node('span', '', label), meter, node('strong', '', amount(count)));
    return row;
  }));
}

function catalogFor(vault) {
  if (discovery.places !== vault.places) {
    discovery.places = vault.places;
    discovery.catalog = discoveryCatalog(vault.places);
  }
  return discovery.catalog;
}

function renderDiscovery(vault, rotate = false) {
  $('discover-empty').hidden = Boolean(vault.places.length);
  $('discover-content').hidden = !vault.places.length;
  if (!vault.places.length) return;
  const { entries, areas } = catalogFor(vault);
  if (discovery.area !== 'all' && !areas.some(area => area.key === discovery.area)) {
    discovery.area = areas.find(area => area.city && area.available)?.key || 'all';
  }
  const areaName = discovery.area === 'all' ? msg('Tüm bölgeler') : discoveryAreaName(areas.find(area => area.key === discovery.area));
  $('discover-area').replaceChildren(new Option(msg('Tüm bölgeler'), 'all'),
    ...areas.map(area => new Option(`${discoveryAreaName(area)} (${amount(area.count)})`, area.key)));
  $('discover-area').value = discovery.area;
  $('discover-interest').value = discovery.interest;
  const scoped = entries.filter(entry => discovery.area === 'all' || entry.area === discovery.area);
  const candidates = discoveryCandidates(scoped, discovery.interest);
  const key = JSON.stringify([discovery.area, discovery.interest, Boolean(state.demo)]);
  const previous = discovery.batch;
  if (rotate || previous?.key !== key || previous.places !== vault.places) {
    let choices;
    // Saving a note or receiving a cross-tab update should keep a batch in place when its choices still fit.
    if (!rotate && previous?.key === key && previous.choices.length === Math.min(3, candidates.length)) {
      const current = new Map(candidates.map(entry => [entry.place.id, entry]));
      const refreshed = previous.choices.map(choice => ({ ...choice, entry: current.get(choice.entry.place.id) }));
      if (refreshed.every(choice => choice.entry)) choices = refreshed;
    }
    if (!choices) {
      const historyField = state.demo ? 'demoHistory' : 'history';
      const liveIds = new Set(vault.places.map(place => place.id));
      const seen = new Set(discovery[historyField].filter(id => liveIds.has(id)));
      choices = discoveryChoices(candidates, seen);
      for (const { entry } of choices) {
        seen.delete(entry.place.id);
        seen.add(entry.place.id);
      }
      discovery[historyField] = [...seen].slice(-200);
      if (!state.demo && choices.length) {
        try { localStorage.setItem(discoveryHistoryKey, JSON.stringify(discovery.history)); } catch { /* Variety still works for the open page. */ }
      }
    }
    const pair = discoveryPair(scoped, discovery.interest, choices.map(({ entry }) => entry.place.id));
    discovery.batch = { key, places: vault.places, choices, pair };
  }
  const { choices, pair } = discovery.batch;
  $('discover-next').hidden = candidates.length <= 3;
  $('discover-status').textContent = choices.length ? msg`${amount(candidates.length)} aday arasından ${amount(choices.length)} öneri` :
    msg('Bu seçime uygun öneri yok. Ziyaret edildi olarak işaretlenen ve kapalı görünen yerler önerilmez.');
  $('discover-picks').replaceChildren(...choices.map(discoverCard));
  renderDiscoveryPair(pair);
  renderDiscoveryStats(scoped, areaName);
}

const healthStatuses = ['closed_permanently', 'removed', 'closed_temporarily'];

const statusSentences = {
  closed_permanently: count => msg`${amount(count)} yer kalıcı olarak kapanmış`,
  removed: count => msg`${amount(count)} yer artık Haritalar’da yok`,
  closed_temporarily: count => msg`${amount(count)} yer geçici olarak kapalı`,
};
const gapNames = { link: msg('harita bağlantısı'), coordinates: msg('konumu'), rating: msg('puanı'), reviews: msg('yorum sayısı'), category: msg('Google türü') };

function filterButton(filter, label, className) {
  const button = node('button', className, msg('Göster'));
  button.type = 'button';
  button.dataset.action = 'health-filter';
  button.dataset.filter = filter;
  button.setAttribute('aria-label', msg`${label}: göster`);
  return button;
}

function statusRow(status, count) {
  const row = node('li', 'health-row attention');
  const mark = node('span', 'health-mark');
  mark.setAttribute('aria-hidden', 'true');
  mark.append(icon('pin'));
  const text = node('span', 'health-text');
  const title = statusSentences[status](count);
  text.append(node('strong', '', title), node('small', '', msg('Google Haritalar’daki son duruma göre')));
  row.append(mark, text, filterButton(status, title, 'button small secondary'));
  return row;
}

function gapRow(key, count) {
  const row = node('li');
  const title = msg`${amount(count)} yerin ${gapNames[key]} yok`;
  row.append(node('span', '', title), filterButton(key, title, 'button small quiet'));
  return row;
}

// One place for the archive's upkeep: backups, copies, categories, closed places and gaps in Google details.
// Every row says what it found in plain words and offers one next step; details from Google sit in one folded group.
function renderHealth(vault) {
  const { places } = vault;
  const duplicates = currentDuplicates().length;
  const automatic = places.filter(place => place.categoryNew).length;
  const uncategorized = places.filter(place => !place.category).length;
  const suggested = uncategorized ? suggestedCount() : 0;
  const backup = state.demo ? null : backupState(state.vault);
  $('health-button').hidden = !places.length;
  $('health-backup').hidden = !backup;
  $('health-backup').classList.toggle('attention', Boolean(backup?.stale));
  // Like the other rows, the title says what was found and the line under it why it matters.
  $('health-backup-title').textContent = !backup?.lastAt ? msg('Henüz yedek yok') : backup.stale ? msg('Yedek bir haftadan eski') : msg('Yedek güncel');
  // Where weekly backups are possible, the line also says whether they are on, since that is the fix for a stale one.
  const weekly = !canAutoBackup() ? '' : backup?.auto ? msg(' · Her hafta otomatik') : msg(' · Otomatik yedek kapalı');
  $('health-backup-detail').textContent = backup?.lastAt ? msg`Son yedek ${backupAge(backup.lastAt)}${weekly}` :
    msg`Tarayıcı verisi silinirse yerlerin de gider.${weekly ? msg(' Her hafta otomatik yedeklemeyi açabilirsin.') : ''}`;
  $('health-duplicates').hidden = !duplicates;
  $('health-duplicates').classList.toggle('attention', Boolean(duplicates));
  $('find-duplicates').hidden = !duplicates;
  $('duplicates-title').textContent = msg`${amount(duplicates)} yer birden fazla kez kayıtlı`;
  $('find-duplicates').setAttribute('aria-label', msg`Kopyaları birleştir, ${amount(duplicates)} yer`);
  $('health-auto').hidden = !automatic;
  $('health-auto').classList.toggle('attention', Boolean(automatic));
  $('health-auto-title').textContent = msg`${amount(automatic)} otomatik kategori onay bekliyor`;
  const reviewed = places.filter(place => place.categoryReview);
  $('health-reviews').hidden = !reviewed.length;
  const kept = reviewed.filter(place => place.categoryReview === 'kept').length;
  const edited = reviewed.filter(place => place.categoryReview === 'changed').length;
  $('health-review-counts').textContent = msg`Aynen kabul edilen ${amount(kept)} · Değiştirilen ${amount(edited)} · Kaldırılan ${amount(reviewed.length - kept - edited)}`;
  $('health-uncategorized').hidden = !uncategorized;
  $('health-uncategorized').classList.toggle('attention', Boolean(suggested));
  $('health-uncategorized-title').textContent = msg`${amount(uncategorized)} yer kategorisiz`;
  // The preview opens only when it has something to show; otherwise an AI assistant can be asked.
  const askable = aiCounts().uncategorized;
  $('health-uncategorized-detail').textContent = suggested ? msg`${amount(suggested)} yer için öneri var` : askable ?
    msg('Şu an öneri yok; yapay zekaya sorabilir ya da kategoriyi elle seçebilirsin.') : msg('Şu an öneri yok; kategoriyi elle seçebilirsin.');
  $('suggest-categories').hidden = !suggested;
  $('health-ai').hidden = Boolean(suggested) || !askable;
  const statuses = [];
  let closed = 0;
  for (const status of healthStatuses) {
    const count = places.filter(place => place.sourceStatus === status).length;
    closed += count;
    if (count) statuses.push(statusRow(status, count));
  }
  $('health-status').replaceChildren(...statuses);
  $('health-status').hidden = !statuses.length;
  const { gaps, incomplete } = placeGaps(places);
  $('health-details').replaceChildren(...gaps.map(([key, count]) => gapRow(key, count)));
  $('health-gaps').hidden = !incomplete;
  $('health-gaps-title').textContent = msg`${amount(incomplete)} yerde eksik bilgi var`;
  const extension = location.protocol === 'chrome-extension:';
  $('health-gaps-hint').textContent = extension ? msg('Listeyi Haritalar’dan yeniden aktarınca bu bilgiler dolar.') :
    msg('Google Takeout ZIP’ini eklemek bu bilgileri tamamlar.');
  $('complete-details').textContent = extension ? msg('Haritalar’dan tamamla') : msg('Takeout ile tamamla');
  const attention = [backup?.stale, duplicates, automatic, suggested, closed].filter(Boolean).length;
  $('health-count').hidden = !attention;
  $('health-ok').hidden = Boolean(attention);
  $('health-count').textContent = amount(attention);
  $('health-button').setAttribute('aria-label', attention ? msg`Arşiv sağlığı, ${amount(attention)} konu` : msg('Arşiv sağlığı'));
  $('health-caption').textContent = attention ? msg`Bakman gereken ${amount(attention)} şey var.` : msg('Arşivinde dikkat gerektiren bir şey yok.');
}

function openHealth() {
  if ($('health-dialog').open) return;
  $('health-dialog').showModal();
  $('health-title').focus();
}

function showHealthFilter(filter) {
  state.view = { type: 'all', name: '' };
  resetFilters();
  state.completeness = filter;
  $('completeness').value = filter;
  setFiltersOpen(true, false);
  pushRoute = true;
  render();
  $('view-title').focus();
}

const shownColumns = () => state.view.type === 'category' ? placeColumns.filter(({ key }) => !hiddenColumns.has(key)) : [];

// Category pages trade the source lists for detail columns. The table keeps room for every shown column and scrolls
// sideways when the window is narrower; on a phone the columns fold back into the line under the name.
function renderColumns() {
  const inCategory = state.view.type === 'category';
  const shown = shownColumns();
  $('lists-column').hidden = inCategory;
  for (const { key, width } of placeColumns) {
    const header = document.querySelector(`#places-table th[data-column="${key}"]`);
    header.hidden = !shown.some(column => column.key === key);
    header.style.width = `${width}px`;
  }
  $('places-table').style.setProperty('--table-min', inCategory ? `${shown.reduce((sum, { width }) => sum + width, tableBaseWidth)}px` : '0px');
  // The column choice belongs to the list, so the map leaves it out.
  $('columns-field').hidden = !inCategory || state.mapMode;
  if ($('columns-field').hidden) toggleColumns(false);
  $('columns-options').replaceChildren(...placeColumns.map(({ key, label }) => {
    const option = node('label', 'multi-option');
    const box = node('input');
    box.type = 'checkbox';
    box.value = key;
    box.checked = !hiddenColumns.has(key);
    option.append(box, node('span', 'multi-name', label));
    return option;
  }));
  $('columns-summary').textContent = hiddenColumns.size ? msg`Sütunlar · ${amount(hiddenColumns.size)} gizli` : msg('Sütunlar');
}

function toggleColumns(open = $('columns-panel').hidden) {
  const panel = $('columns-panel');
  panel.hidden = !open;
  $('columns-toggle').setAttribute('aria-expanded', String(open));
  if (!open) return;
  // The menu opens toward the side with room, so it never runs off the window's right edge.
  panel.classList.remove('align-end');
  panel.classList.toggle('align-end', panel.getBoundingClientRect().right > document.documentElement.clientWidth - 8);
  panel.querySelector('input').focus();
}

function setColumns(hidden) {
  hiddenColumns = new Set(hidden);
  try { localStorage.setItem(hiddenColumnsKey, JSON.stringify([...hiddenColumns])); } catch { /* The choice then lasts until the page closes. */ }
  renderColumns();
  renderResults();
}

function columnCell(place, key) {
  const cell = node('td', `column-cell ${key}-cell`);
  cell.dataset.column = key;
  const rating = ratingValue(place.rating);
  const reviews = reviewCountValue(place.reviewCount);
  const value = {
    rating: rating === null ? '' : amount(rating),
    reviews: reviews === null ? '' : amount(reviews),
    visit: visitStatusLabels[visitStatusValue(place.visitStatus)] || '',
    tags: (place.personalTags || []).join(', '),
    type: place.sourceCategory || '',
  }[key];
  if (!value) {
    const empty = node('span', 'column-empty', '—');
    empty.setAttribute('aria-label', msg('Yok'));
    cell.append(empty);
    return cell;
  }
  const text = node('span', 'column-text', value);
  if (key === 'rating') {
    const star = node('span', 'rating-star', '★');
    star.setAttribute('aria-hidden', 'true');
    text.replaceChildren(star, ` ${amount(rating)}`);
  }
  if (['tags', 'type'].includes(key)) text.title = value;
  cell.append(text);
  return cell;
}

function rowFor(place) {
  const row = node('tr');
  row.dataset.id = place.id;
  row.classList.toggle('category-new-row', Boolean(place.categoryNew));
  const selectCell = node('td', 'select-cell');
  const checkbox = node('input');
  checkbox.type = 'checkbox';
  checkbox.dataset.selectPlace = place.id;
  checkbox.setAttribute('aria-label', msg`${place.name} için seçim`);
  selectCell.append(checkbox);

  const nameCell = node('td');
  const name = node('button', 'place-name');
  name.type = 'button';
  name.dataset.action = 'edit-place';
  name.dataset.id = place.id;
  // A category page already names the category, and Kategorisiz has none, so both drop the category column.
  const withoutCategory = ['category', 'uncategorized'].includes(state.view.type);
  const title = node('span', 'place-title');
  const heading = node('span', 'place-heading');
  heading.append(node('strong', '', place.name));
  if (place.categoryNew) {
    const label = node('span', 'row-new-label', msg('Otomatik'));
    label.title = msg('Kategori yer eklenirken otomatik atandı. Doğruysa onayla, değilse değiştir.');
    heading.append(label);
  }
  if (sourceStatusLabels[place.sourceStatus] && place.sourceStatus !== 'operational') {
    heading.append(node('span', 'place-source-status', sourceStatusLabels[place.sourceStatus]));
  }
  title.append(heading);
  // One line of details keeps rows compact; the full text stays available as a tooltip.
  const metadata = node('small', 'place-meta');
  const add = (...parts) => {
    if (metadata.childNodes.length) metadata.append(' · ');
    metadata.append(...parts);
  };
  const distance = state.view.distances?.get(place.id);
  if (distance !== undefined) add(node('span', 'place-distance', distance < 1 ?
    `${amount(Math.round(distance * 1000))} m` : `${amount(Math.round(distance * 10) / 10)} km`));
  // On a category page the line repeats the shown columns for phones, where the columns themselves are folded away.
  const columns = shownColumns();
  const inCategory = state.view.type === 'category';
  if (inCategory) metadata.classList.add('column-meta');
  const shows = key => !inCategory || columns.some(column => column.key === key);
  const rating = ratingValue(place.rating);
  const reviews = reviewCountValue(place.reviewCount);
  if (rating !== null && shows('rating')) {
    const star = node('span', 'rating-star', '★');
    star.setAttribute('aria-hidden', 'true');
    add(node('span', 'sr-only', msg('Google puanı ')), star, ` ${amount(rating)}`);
  }
  if (reviews !== null && shows('reviews')) add(msg`${amount(reviews)} yorum`);
  if (place.sourceCategory && shows('type')) add(place.sourceCategory);
  const personal = [shows('visit') && visitStatusLabels[visitStatusValue(place.visitStatus)],
    ...(shows('tags') ? place.personalTags || [] : [])].filter(Boolean);
  if (personal.length) add(node('span', 'place-personal', personal.join(' · ')));
  if (metadata.childNodes.length) {
    metadata.title = metadata.textContent.replace(msg('Google puanı ★'), '★');
    title.append(metadata);
  }
  name.append(title);
  nameCell.append(name);

  const lists = node('td', 'lists-cell');
  const listText = node('span', 'list-text', place.lists.length > 2 ? `${place.lists.slice(0, 2).join(', ')} +${place.lists.length - 2}` : place.lists.join(', '));
  if (place.lists.length) listText.title = place.lists.join(', ');
  lists.append(listText);
  const category = node('td', 'category-cell');
  const pick = node('button', 'category-pick');
  pick.type = 'button';
  pick.dataset.action = 'row-category';
  pick.dataset.id = place.id;
  pick.title = place.category ? msg`${categoryText(place.category)} · Kategoriyi değiştir` : msg('Kategori seç');
  pick.setAttribute('aria-label', place.category ? msg`${place.name} · Kategori: ${categoryText(place.category)}. Değiştir` : msg`${place.name} için kategori seç`);
  if (place.category) {
    const label = node('span', 'category-label');
    label.append(categoryMark(place.category), node('span', 'category-text', categoryText(place.category)));
    pick.append(label);
  } else {
    const empty = node('span', 'category-empty');
    empty.append(msg('Kategorisiz'), icon('plus'));
    pick.append(empty);
  }
  category.append(pick);

  const mapCell = node('td', 'external-cell');
  const link = node('a', 'icon-button');
  const target = mapTarget(place);
  link.href = target.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = mapActionLabels[target.kind];
  link.setAttribute('aria-label', `${place.name} · ${link.title}`);
  link.append(icon('external'));
  const remove = node('button', 'icon-button row-delete');
  remove.type = 'button';
  remove.dataset.action = 'delete-row';
  remove.dataset.id = place.id;
  remove.title = msg('Sil');
  remove.setAttribute('aria-label', msg`${place.name} · Sil`);
  remove.append(icon('trash'));
  mapCell.append(remove, link);
  row.append(selectCell, nameCell, ...(inCategory ? columns.map(({ key }) => columnCell(place, key)) : [lists]),
    ...(withoutCategory ? [] : [category]), mapCell);
  return row;
}

function matchesArchiveSearch(place, query) {
  const country = placeCountry(place);
  const subtype = sourceSubtype(place.sourceCategory);
  return matchesSearch(place, query, [country, countryLabel(country, uiLocale), categoryText(place.category), subtype?.tr, subtype?.en]);
}

function renderResults(current = viewPlaces(visibleVault().places)) {
  const { minimumRating, minimumReviews, completeness, personalTag, visitFilter, reviewedOnly, query } = state;
  const missingField = Object.hasOwn(placeGapFields, completeness) ? placeGapFields[completeness].missing : null;
  const matches = current.filter(place => Object.keys(multiFilters).every(field => matchesMulti(place, field)) &&
    (!minimumRating || (ratingValue(place.rating) ?? -1) >= Number(minimumRating)) &&
    (!minimumReviews || (reviewCountValue(place.reviewCount) ?? -1) >= Number(minimumReviews)) &&
    (!missingField || missingField(place)) &&
    (!Object.hasOwn(sourceStatusLabels, completeness) || place.sourceStatus === completeness) &&
    (!personalTag || (place.personalTags || []).some(tag => sameLabel(tag, personalTag))) &&
    (!visitFilter || (visitStatusValue(place.visitStatus) || 'unassigned') === visitFilter) &&
    (!reviewedOnly || place.myReview) &&
    (!state.newOnly || place.categoryNew) &&
    (!state.area || inMapArea(place, state.area)) &&
    (!query || matchesArchiveSearch(place, query)));
  if (state.sort === 'recent') {
    const position = new Map(matches.map((place, index) => [place.id, index]));
    matches.sort((left, right) => (right.addedAt ?? 0) - (left.addedAt ?? 0) || position.get(right.id) - position.get(left.id));
  }
  else if (state.sort === 'saved') {
    matches.sort((left, right) => (left.savedAt ?? Infinity) - (right.savedAt ?? Infinity) || collator.compare(left.name, right.name));
  }
  else if (state.sort === 'distance' && state.view.distances) {
    matches.sort((left, right) => state.view.distances.get(left.id) - state.view.distances.get(right.id) || collator.compare(left.name, right.name));
  }
  else if (state.sort === 'category') {
    matches.sort((left, right) => collator.compare(left.category || '\uffff', right.category || '\uffff') || collator.compare(left.name, right.name));
  } else if (metricSorts[state.sort]) {
    const metric = metricSorts[state.sort];
    matches.sort((left, right) => (metric(right) ?? -1) - (metric(left) ?? -1) || collator.compare(left.name, right.name));
  } else {
    matches.sort((left, right) => collator.compare(left.name, right.name));
  }
  if (state.selected.size) {
    const visibleIds = new Set(matches.map(place => place.id));
    for (const id of state.selected) if (!visibleIds.has(id)) state.selected.delete(id);
  }
  state.results = matches;
  const pages = Math.ceil(matches.length / pageSize);
  state.page = Math.min(state.page, Math.max(0, pages - 1));
  const start = state.page * pageSize;
  $('places-body').replaceChildren(...matches.slice(start, start + pageSize).map(rowFor));
  $('rows-area').hidden = state.mapMode || !matches.length;
  // An area with nothing in it keeps the map on screen, so the person can move it and search again.
  $('no-results').hidden = Boolean(matches.length) || (state.mapMode && Boolean(state.area));
  $('area-bar').hidden = !state.area;
  const activeFilters = activeFilterCount();
  $('filter-count').hidden = !activeFilters;
  $('filter-count').textContent = amount(activeFilters);
  $('filter-toggle').setAttribute('aria-label', activeFilters ? msg`Filtreler, ${amount(activeFilters)} etkin` : msg('Filtreler'));
  $('filter-clear').hidden = !activeFilters;
  const narrowed = Boolean(query || activeFilters || state.newOnly);
  $('no-results-title').textContent = narrowed ? msg('Eşleşen yer yok') : msg('Bu görünümde yer yok');
  $('no-results-copy').textContent = state.area && !narrowed ? msg('Bu harita alanında yer yok. Alanı kaldır veya haritada başka bir bölge seç.') : narrowed ? msg('Aramayı değiştir veya filtreleri temizle.') :
    state.view.type === 'nearby' ? msg('Bu yarıçap içinde koordinatlı kayıt bulunamadı. Daha geniş bir yarıçap seçebilirsin.') :
      state.view.type === 'category' ? msg('Tüm yerler’den istediğin yerleri seçip bu kategoriye ekleyebilirsin. Bir satırdaki kategoriye tıklaman da yeter.') : msg('Eklediğin yerler burada görünür.');
  $('clear-filters').hidden = !narrowed;
  $('pager').hidden = pages <= 1;
  $('page-count').textContent = `${amount(state.page + 1)} / ${amount(pages)}`;
  document.querySelector('[data-action="prev"]').disabled = state.page === 0;
  document.querySelector('[data-action="next"]').disabled = state.page + 1 >= pages;
  $('result-count').textContent = pages > 1 ? msg`${amount(start + 1)} - ${amount(Math.min(start + pageSize, matches.length))} / ${amount(matches.length)} yer` : msg`${amount(matches.length)} yer`;
  renderSelection();
  renderMap();
  syncLocation();
}

// The map shows every place of the view that has a position, not only the current page of the list.
function renderMap() {
  const showing = state.view.type !== 'discover' && state.mapMode && Boolean(state.results.length || state.area);
  $('show-list').setAttribute('aria-pressed', String(!state.mapMode));
  $('show-map').setAttribute('aria-pressed', String(state.mapMode));
  $('map-area').hidden = !showing;
  if (!showing) {
    mapState.shown = false;
    return;
  }
  const points = mapPoints(state.results, categoryIcon);
  const located = points.features.length;
  const status = !mapState.consent ? '' : mapState.failed ? msg('Harita yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.') :
    !mapState.view ? msg('Harita yükleniyor…') : located || state.area ? '' : msg('Bu görünümdeki yerlerin konumu kayıtlı değil, bu yüzden haritada gösterilemiyor.');
  $('map-consent').hidden = mapState.consent;
  $('map-status').hidden = !status;
  $('map-status-text').textContent = status;
  $('map-retry').hidden = !mapState.failed;
  // The empty map box stays in place while the map loads, so the page does not jump when it appears.
  $('map-canvas').hidden = !mapState.consent || mapState.failed;
  $('map-footer').hidden = !mapState.view;
  $('map-count').textContent = state.area ? (located ? msg`Bu alanda ${amount(located)} yer` : msg('Bu alanda kayıtlı yer yok')) :
    msg`Haritada ${amount(located)} yer${points.missing ? msg` · ${amount(points.missing)} yerin konumu yok` : ''}`;
  $('search-area').hidden = !mapState.moved;
  if (mapState.view) {
    mapState.view.show(points, Boolean(state.area));
    if (!mapState.shown) mapState.view.resize();
    mapState.shown = true;
  } else if (mapState.consent && !mapState.opening && !mapState.failed) void openMap();
}

async function openMap() {
  mapState.opening = true;
  try {
    // The extension carries MapLibre with it; the single file fetches it the first time the map opens.
    const base = location.protocol === 'chrome-extension:' ? new URL('../vendor/maplibre-gl/', location.href).href : null;
    mapState.library ||= loadMapLibrary(base).catch(error => {
      mapState.library = null;
      throw error;
    });
    mapState.view = await openPlaceMap(await mapState.library, $('map-canvas'), mapCard, area => {
      mapState.moved = area;
      $('search-area').hidden = !area;
    });
  } catch {
    mapState.failed = true;
  }
  mapState.opening = false;
  renderMap();
}

// The card that opens on a map pin: one place with its details, or the list of places saved at one spot.
function mapCard(ids) {
  const byId = new Map(state.results.map(place => [place.id, place]));
  const places = ids.flatMap(id => byId.get(id) || []);
  const card = node('div', 'map-card');
  if (places.length !== 1) {
    card.append(node('strong', 'map-card-title', places.length ? msg`Burada ${amount(places.length)} yer var` : msg('Bu yer artık bu görünümde yok')));
    const list = node('ul', 'map-card-list');
    for (const place of places) {
      const open = node('button', 'map-card-place', place.name);
      open.type = 'button';
      open.dataset.action = 'edit-place';
      open.dataset.id = place.id;
      const item = node('li');
      item.append(open);
      list.append(item);
    }
    if (places.length) card.append(list);
    return card;
  }
  const [place] = places;
  const category = node('span', 'map-card-line');
  if (place.category) category.append(categoryMark(place.category), node('span', '', categoryText(place.category)));
  else category.append(node('span', 'category-empty', msg('Kategorisiz')));
  card.append(node('strong', 'map-card-title', place.name), category);
  const rating = ratingValue(place.rating);
  const reviews = reviewCountValue(place.reviewCount);
  const score = [rating !== null && `★ ${amount(rating)}`, reviews !== null && msg`${amount(reviews)} yorum`].filter(Boolean);
  if (score.length) card.append(node('span', 'map-card-line', score.join(' · ')));
  if (place.address) card.append(node('span', 'map-card-line map-card-address', place.address));
  const actions = node('div', 'map-card-actions');
  const details = node('button', 'button small secondary', msg('Ayrıntılar'));
  details.type = 'button';
  details.dataset.action = 'edit-place';
  details.dataset.id = place.id;
  const target = mapTarget(place);
  const link = node('a', 'button small quiet', mapActionLabels[target.kind]);
  link.href = target.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  actions.append(details, link);
  card.append(actions);
  return card;
}

// Views and filters live in the address so reloads, the back button and bookmarks keep them.
const routeFilters = [['puan', 'minimumRating'], ['yorum', 'minimumReviews'],
  ['kayit', 'completeness'], ['etiket', 'personalTag'], ['ziyaret', 'visitFilter']];
const routePaths = { uncategorized: 'kategorisiz', auto: 'otomatik', discover: 'kesfet' };
const ownsHash = () => location.hash === historyHash || location.hash.startsWith(quickAddHash);

function currentRoute() {
  const { type, name } = state.view;
  if (type === 'discover') {
    const params = new URLSearchParams({ bolge: discovery.area ?? 'all', ilgi: discovery.interest });
    return `#/kesfet?${params}`;
  }
  const path = routePaths[type] || (type === 'category' ? `kategori/${encodeURIComponent(name)}` :
    type === 'list' ? `liste/${encodeURIComponent(name)}` : type === 'nearby' ? `yakin/${encodeURIComponent(state.view.originId)}` : '');
  const params = new URLSearchParams();
  const query = $('search').value.trim();
  if (query) params.set('q', query);
  for (const [key, field] of routeFilters) if (state[field]) params.set(key, state[field]);
  for (const [field, { route }] of Object.entries(multiFilters)) for (const value of state[field]) params.append(route, value);
  if (state.reviewedOnly) params.set('degerlendirme', '1');
  if (state.newOnly) params.set('otomatik', '1');
  if (type === 'nearby' && state.view.radius !== 5) params.set('yaricap', state.view.radius);
  if (state.sort !== (type === 'nearby' ? 'distance' : 'name')) params.set('sirala', state.sort);
  if (state.page) params.set('sayfa', state.page + 1);
  if (state.mapMode) params.set('gorunum', 'harita');
  if (state.area) params.set('alan', areaText(state.area));
  const search = params.toString();
  return path || search ? `#/${path}${search ? `?${search}` : ''}` : '';
}

function syncLocation() {
  const push = pushRoute;
  pushRoute = false;
  const route = currentRoute();
  if (ownsHash() || route === location.hash) return;
  const url = new URL(location.href);
  url.hash = route;
  history[push ? 'pushState' : 'replaceState'](history.state, '', url.href);
}

function applyRoute() {
  if (ownsHash()) return;
  const [path, search = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [section, ...rest] = path.split('/');
  let name = '';
  try { name = decodeURIComponent(rest.join('/')); } catch { /* A damaged address opens the whole archive. */ }
  const params = new URLSearchParams(search);
  const vault = visibleVault();
  const origin = section === 'yakin' ? vault.places.find(place => place.id === name) : null;
  resetFilters();
  const type = Object.entries(routePaths).find(([, value]) => value === section)?.[0];
  if (type) state.view = { type, name: '' };
  else if (['kategori', 'liste'].includes(section) && name) state.view = { type: section === 'kategori' ? 'category' : 'list', name };
  else if (hasCoordinates(origin)) {
    state.view = { type: 'nearby', originId: origin.id, name: msg`${origin.name} çevresi`, radius: [1, 5, 20, 50].includes(Number(params.get('yaricap'))) ? Number(params.get('yaricap')) : 5 };
  } else state.view = { type: 'all', name: '' };
  if (type === 'discover') {
    discovery.area = params.get('bolge');
    const interest = params.get('ilgi');
    discovery.interest = ['all', 'food', 'coffee', 'explore'].includes(interest) ? interest : 'all';
    return;
  }
  const query = params.get('q') || '';
  $('search').value = query;
  state.query = fold(query);
  for (const [key, field] of routeFilters) {
    state[field] = params.get(key) || '';
    $(filterInputs[field]).value = state[field];
  }
  for (const [field, { route }] of Object.entries(multiFilters)) state[field] = [...new Set(params.getAll(route).filter(Boolean))];
  state.reviewedOnly = params.get('degerlendirme') === '1';
  state.newOnly = params.get('otomatik') === '1';
  const sort = params.get('sirala');
  state.sort = [...$('sort').options].some(option => option.value === sort) ? sort : state.view.type === 'nearby' ? 'distance' : 'name';
  state.page = Math.max(0, (Number.parseInt(params.get('sayfa'), 10) || 1) - 1);
  state.mapMode = params.get('gorunum') === 'harita';
  state.area = areaValue(params.get('alan') || '');
  if (activeFilterCount()) setFiltersOpen(true, false);
}

function renderSelection() {
  const selected = state.selected.size;
  $('bulk-bar').hidden = !selected;
  $('bulk-uncategorize').hidden = state.view.type !== 'category';
  $('bulk-count').textContent = msg`${amount(selected)} yer seçildi`;
  $('select-all').checked = Boolean(selected && selected === state.results.length);
  $('select-all').indeterminate = Boolean(selected && selected < state.results.length);
  for (const checkbox of $('places-body').querySelectorAll('[data-select-place]')) {
    checkbox.checked = state.selected.has(checkbox.dataset.selectPlace);
    checkbox.closest('tr').classList.toggle('is-selected', checkbox.checked);
  }
}

function resetFilters() {
  state.query = '';
  state.newOnly = false;
  $('search').value = '';
  $('show-new-only').checked = false;
  clearFilterValues();
}

// Empties the filter panel but keeps the search and the view.
function clearFilterValues() {
  state.reviewedOnly = false;
  state.area = null;
  mapState.moved = null;
  state.page = 0;
  state.selected.clear();
  $('reviewed-only').checked = false;
  for (const [field, id] of Object.entries(filterInputs)) {
    state[field] = '';
    $(id).value = '';
  }
  for (const [field, { id }] of Object.entries(multiFilters)) {
    state[field] = [];
    $(`${id}-search`).value = '';
    toggleMulti(field, false);
  }
  showReviewValidation(false);
}

function resetView() {
  state.view = { type: 'all', name: '' };
  resetFilters();
}

function changeView(type, name) {
  state.view = { type, name };
  resetFilters();
  pushRoute = true;
  render();
  document.querySelector('.nav-item[aria-current]')?.focus();
}

function issuesList(issues) {
  const list = node('ul', 'issue-list');
  for (const issue of issues.slice(0, 12)) list.append(node('li', '', `${issue.name}: ${issue.message}`));
  if (issues.length > 12) list.append(node('li', '', msg`${amount(issues.length - 12)} dosya daha atlandı.`));
  return list;
}

function notice(message, issues = [], warning = false,
  { deleted, merged, categorized, listRemoval, canOpenHistory = false, canBackup = false, categorize = null, restore = '' } = {}) {
  undoDeletion = deleted;
  undoMerge = merged;
  undoCategorize = categorized;
  undoList = listRemoval;
  categorizeScope = categorize;
  const container = $('notice');
  container.hidden = false;
  container.classList.toggle('warning', warning);
  const close = node('button', 'icon-button');
  close.type = 'button';
  close.dataset.action = 'dismiss';
  close.setAttribute('aria-label', msg('Bildirimi kapat'));
  close.append(icon('close'));
  container.replaceChildren(icon(warning ? 'info' : 'check'), node('p', '', message), close);
  if (undoDeletion || undoMerge || undoCategorize || undoList) {
    const undo = node('button', 'button small secondary', msg('Geri al'));
    undo.type = 'button';
    undo.dataset.action = undoDeletion ? 'undo-delete' : undoMerge ? 'undo-merge' : undoCategorize ? 'undo-categorize' : 'undo-list';
    container.insertBefore(undo, close);
  }
  if (restore) {
    const bring = node('button', 'button small secondary', msg('Geri getir'));
    bring.type = 'button';
    bring.dataset.action = 'restore-forgotten';
    bring.dataset.id = restore;
    container.insertBefore(bring, close);
  }
  if (canOpenHistory) {
    const history = node('button', 'button small secondary', msg('Geçmişi aç'));
    history.type = 'button';
    history.dataset.action = 'open-history';
    container.insertBefore(history, close);
  }
  if (categorize) {
    const preview = node('button', 'button small primary', msg('Önizle'));
    preview.type = 'button';
    preview.dataset.action = 'preview-categories';
    container.insertBefore(preview, close);
  }
  if (canBackup) {
    const backup = node('button', 'button small secondary', msg('Şimdi yedekle'));
    backup.type = 'button';
    backup.dataset.action = 'backup-now';
    container.insertBefore(backup, close);
  }
  if (issues.length) {
    const details = node('details');
    details.append(node('summary', '', msg`Dosya ayrıntıları (${amount(issues.length)})`), issuesList(issues));
    container.append(details);
  }
}

async function updateVault(change, real = false) {
  if (state.demo && !real) state.demo = { ...state.demo, ...change(state.demo) };
  else {
    state.vault = await storage.update(change);
    readVersion += 1;
    changes?.postMessage('archive-updated');
  }
}

// After an import, one sentence says how the places just added could be sorted; the preview decides the rest.
function categoryProposal(ids) {
  const plan = categoryPlan(visibleVault(), ids, uiLocale);
  const sorted = planCount(plan);
  if (sorted) return { scope: ids, message: msg` Bunlardan ${amount(sorted)} yer ${amount(plan.groups.length)} kategoriye ayrılabilir.` };
  if (plan.guesses.length) return { scope: ids, message: msg` ${amount(guessCount(plan))} yer için kategori tahmini var.` };
  return { scope: null, message: '' };
}

const historySourceLabels = { maps: msg('Google Haritalar'), 'google-saved': msg('Google hesabı (API)'), takeout: 'Google Takeout', file: msg('Dosya') };
const historySourceIcons = { maps: 'pin', 'google-saved': 'download', takeout: 'download', file: 'file' };

function coverageNotice(id) {
  const incomplete = state.vault.importHistory?.find(entry => entry.id === id)?.coverage?.incomplete;
  return incomplete ? msg` ${amount(incomplete)} yerde eksik alan var.` : '';
}

function historyRow(entry, open) {
  const row = node('li');
  const details = node('details', 'history-item');
  details.dataset.id = entry.id;
  details.open = open;
  // The summary has three levels. The name and the time; one plain line of what happened, with the new places the
  // only thing set apart; and, only when something needs a look, one line in the warning colour. The rest is inside.
  const summary = node('summary', 'history-item-summary');
  const mark = node('span', 'option-icon');
  mark.append(icon(historySourceIcons[entry.source]));
  const main = node('span', 'history-main');
  const heading = node('span', 'history-heading');
  const date = new Date(entry.date);
  const time = node('time', 'history-date', historyDateFormat.format(date));
  time.dateTime = date.toISOString();
  heading.append(node('span', 'history-item-title', entry.title), time);
  const unknownTotal = entry.source === 'maps' && entry.expected === null;
  const read = entry.expected === null ? amount(entry.read) : `${amount(entry.read)} / ${amount(entry.expected)}`;
  const line = node('span', 'history-facts',
    msg`${historySourceLabels[entry.source]} · ${read} ${entry.source === 'maps' ? msg('yer') : msg('satır')} okundu${unknownTotal ? msg(' (toplam bilinmiyor)') : ''} · `);
  line.append(entry.rejected ? msg('bu denemede yer kaydedilmedi') : entry.added ? node('strong', 'history-new', msg`${amount(entry.added)} yeni yer`) : msg('yeni yer yok'));
  const status = importStatus(entry);
  const remaining = entry.expected === null ? 0 : Math.max(0, entry.expected - entry.read);
  const alerts = [
    [msg('Tamamlandı'), msg('Okuma bitti')].includes(status) ? '' : status,
    remaining ? msg`${amount(remaining)} yer eksik` : '',
    entry.pending ? msg`${amount(entry.pending)} yer kontrol bekliyor` : '',
    entry.closedIds ? msg`${amount(entry.closedIds.length)} yer Haritalar’da kapanmış` : '',
  ].filter(Boolean);
  main.append(heading, line);
  if (alerts.length) {
    const warning = node('span', 'history-alerts');
    warning.append(icon('info'), node('span', '', alerts.join(' · ')));
    main.append(warning);
  }
  if (!entry.rejected && entry.previousRead !== null && entry.read > entry.previousRead) {
    main.append(node('span', 'history-comparison', msg`Önceki denemeye göre ${amount(entry.read - entry.previousRead)} yer daha okundu.`));
  }
  summary.append(mark, main, icon('chevron'));
  details.append(summary);
  const body = node('div', 'history-item-body');
  const facts = [
    [msg('Başlangıç toplamı'), entry.initialExpected !== null && entry.initialExpected !== entry.expected ? entry.initialExpected : null],
    [msg('Önceki denemede okunan'), entry.previousRead], [msg('Arşivde zaten vardı'), entry.rejected ? null : entry.matched],
    [msg('Güncellenen yer'), entry.updated], [msg('Tekrar eden satır'), entry.duplicateRows || null],
    [msg('Atlanan satır'), entry.skipped || null], [msg('Okunamayan dosya'), entry.issues || null], [msg('Eklenen değerlendirme'), entry.reviews || null],
    [msg('Haritalar dışı kayıt'), entry.filtered || null], [msg('Silindiği için eklenmeyen'), entry.forgottenIds?.length || null],
  ];
  const stats = node('dl', 'history-stats');
  for (const [label, value] of facts) {
    if (value === null) continue;
    const group = node('div');
    group.append(node('dt', '', label), node('dd', '', amount(value)));
    stats.append(group);
  }
  body.append(stats);
  if (entry.coverage) {
    const { total, incomplete, missing } = entry.coverage;
    const note = incomplete ?
      msg`Aktarma sonunda ${amount(total)} yerin ${amount(incomplete)} tanesinde aşağıdaki alanlar eksikti.` :
      msg`Aktarma sonunda ${amount(total)} yerin temel alanları doluydu.`;
    body.append(node('h3', '', msg('Eksik alanlar')), node('p', 'history-coverage-note', note));
    if (incomplete) {
      const gaps = node('dl', 'history-stats');
      for (const [key, { label }] of Object.entries(placeGapFields)) {
        if (!missing[key]) continue;
        const group = node('div');
        group.append(node('dt', '', label), node('dd', '', msg`${amount(missing[key])} yer`));
        gaps.append(group);
      }
      body.append(gaps);
    }
  }
  const stillDeleted = deletedPlaces(state.vault).filter(place => entry.forgottenIds?.includes(place.id)).length;
  if (stillDeleted) {
    const bring = node('button', 'button small secondary', msg`Silinen ${amount(stillDeleted)} yeri geri getir`);
    bring.type = 'button';
    bring.dataset.action = 'restore-forgotten';
    bring.dataset.id = entry.id;
    body.append(bring);
  }
  if (entry.unseenIds?.length) {
    const seenBefore = state.vault.places.filter(place => entry.unseenIds.includes(place.id)).length;
    if (seenBefore) {
      const review = node('button', 'button small secondary', msg`Görülmeyen ${amount(seenBefore)} yeri incele`);
      review.type = 'button';
      review.dataset.action = 'review-unseen';
      review.dataset.id = entry.id;
      body.append(review);
    }
  }
  if (entry.lists.length) {
    const lists = node('ul', 'history-lists');
    for (const list of entry.lists) lists.append(node('li', '', msg`${list.name} · ${amount(list.read)} satır`));
    body.append(node('h3', '', msg('Kaynak listelerde okunanlar')), lists);
  }
  details.append(body);
  row.append(details);
  return row;
}

function renderHistory() {
  const entries = state.vault.importHistory || [];
  const list = $('history-list');
  const openIds = new Set([...list.querySelectorAll('details[open]')].map(item => item.dataset.id));
  const focusedId = document.activeElement?.closest('.history-item')?.dataset.id;
  list.replaceChildren(...entries.slice(0, historyLimit).map(entry => historyRow(entry, openIds.has(entry.id))));
  $('history-empty').hidden = Boolean(entries.length);
  $('history-summary').hidden = !entries.length;
  $('history-summary').textContent = msg`${amount(entries.length)} aktarma · en yenisi en üstte. Ayrıntılar için birine tıkla.`;
  $('history-more').hidden = entries.length <= historyLimit;
  if (focusedId) [...list.querySelectorAll('details')].find(item => item.dataset.id === focusedId)?.querySelector('summary').focus();
}

function openHistory() {
  if ($('history-dialog').open) return;
  historyLimit = pageSize;
  renderHistory();
  if (location.hash !== historyHash) {
    const url = new URL(location.href);
    url.hash = historyHash;
    history.replaceState(history.state, '', url.href);
  }
  $('history-dialog').showModal();
  $('history-title').focus();
}

// Leaving the history address closes the dialog through popstate, like any other window.
function showHistoryFromLink() {
  if (location.hash === historyHash) openHistory();
}

function reviewUnseen(id) {
  const entry = state.vault.importHistory?.find(item => item.id === id);
  if (!entry?.unseenIds?.length) return;
  $('history-dialog').close();
  state.demo = null;
  state.view = { type: 'unseen', name: msg('Bu okumada görünmeyen yerler'), ids: new Set(entry.unseenIds) };
  resetFilters();
  notice(msg`${entry.title} listesi yeniden okunduğunda bu eski kayıtlar görülmedi. Yerleri burada inceleyebilirsin.`);
  render();
  $('view-title').focus();
}

function openImport() {
  if ($('import-dialog').open) return;
  $('import-feedback').hidden = true;
  $('import-dialog').showModal();
}

function importFeedback(message, issues = [], progress = false) {
  const feedback = $('import-feedback');
  feedback.hidden = false;
  feedback.classList.toggle('progress', progress);
  feedback.replaceChildren(node('p', '', message));
  if (issues.length) feedback.append(issuesList(issues));
}

async function importFiles(files, options) {
  if (!files.length || state.importBusy || state.writing) return;
  state.importBusy = true;
  const controller = new AbortController();
  importController = controller;
  openImport();
  const pickers = $('import-dialog').querySelectorAll('.import-actions button');
  for (const picker of pickers) picker.disabled = true;
  $('cancel-import').hidden = false;
  $('cancel-import').disabled = false;
  importFeedback(msg('Dosyalar okunuyor…'), [], true);
  try {
    const batch = await readFiles(files, {
      ...options, signal: controller.signal,
      onProgress({ file, current, total, entry, entries }) {
        const detail = entries > 1 ? msg` · Arşivdeki dosya ${amount(entry)} / ${amount(entries)}` : '';
        importFeedback(`${amount(current)} / ${amount(total)} · ${file}${detail}`, [], true);
      },
    });
    controller.signal.throwIfAborted();
    const info = fileImportInfo(files, batch);
    if (batch.takeout?.places.length || batch.takeout?.reviews.length) {
      await openTakeoutPreview(batch, info, controller.signal);
      return;
    }
    if (!batch.places.length && !batch.categories.length && !batch.importHistory.length) {
      importFeedback(msg('Eklenebilecek bir yer bulunamadı.'), batch.issues);
      if (batch.skipped && !batch.issues.length) importFeedback(msg`${amount(batch.skipped)} satır konum kaydı olarak okunamadı.`);
      else if (batch.filtered && !batch.issues.length) importFeedback(msg`${amount(batch.filtered)} kayıt Google Haritalar bağlantısı içermediği için atlandı.`);
      return;
    }
    let summary;
    importController = null;
    $('cancel-import').hidden = true;
    importFeedback(msg('Yerler arşive kaydediliyor…'), [], true);
    await updateVault(vault => {
      summary = mergeImport(vault, batch.places, batch.categories, { deleted: deletedPlaces(vault) });
      const recorded = recordImport(vault, { places: summary.places, categories: summary.categories }, {
        ...info, added: summary.added, matched: summary.merged, observed: summary.observed, forgottenIds: summary.forgotten,
      }, batch.importHistory);
      // Icons from a backup fill in categories that have none here; icons already chosen in this archive stay.
      return batch.categoryIcons ? { ...recorded, categoryIcons: { ...batch.categoryIcons, ...vault.categoryIcons } } : recorded;
    }, true);
    state.demo = null;
    resetView();
    render();
    $('import-dialog').close();
    const counts = [];
    if (summary.added) counts.push(msg`${amount(summary.added)} yeni yer eklendi`);
    if (summary.merged) counts.push(msg`${amount(summary.merged)} kayıt eşleştirildi`);
    if (summary.forgotten.length) counts.push(msg`${amount(summary.forgotten.length)} yer daha önce sildiğin için eklenmedi`);
    if (batch.skipped) counts.push(msg`${amount(batch.skipped)} satır atlandı`);
    if (batch.filtered) counts.push(msg`${amount(batch.filtered)} Haritalar dışı kayıt atlandı`);
    if (batch.issues.length) counts.push(msg`${amount(batch.issues.length)} dosya okunamadı`);
    let message = counts.length ? `${counts.join(', ')}.` : msg('Arşiv yedeği eklendi.');
    const proposal = categoryProposal(summary.observed);
    message += proposal.message + coverageNotice(info.id);
    if (!storage.persistent) message += msg(' Bu oturumu kapatmadan önce JSON yedeği indir.');
    notice(message, batch.issues, Boolean(batch.issues.length || !storage.persistent),
      { canOpenHistory: true, canBackup: backupReminder(), categorize: proposal.scope, restore: summary.forgotten.length ? info.id : '' });
    void runAutoBackup(false);
  } catch (error) {
    if (controller.signal.aborted) importFeedback(msg('Okuma iptal edildi. Yeni dosya seçebilirsin.'), [], true);
    else importFeedback(msg('Yerler eklenemedi.'), [{ name: msg('İşlem'), message: error.message }]);
  } finally {
    importController = null;
    state.importBusy = false;
    $('cancel-import').hidden = true;
    for (const picker of pickers) picker.disabled = false;
  }
}

function cancelImport() {
  if (!importController) return;
  importController.abort();
  $('cancel-import').disabled = true;
  importFeedback(msg('Okuma durduruluyor…'), [], true);
}

function takeoutCandidate(choice) {
  const { place, candidates, decision, allowNew } = choice;
  const row = node('div', 'takeout-candidate');
  row.append(node('strong', '', place.name));
  const context = [place.lists.join(', '), place.address].filter(Boolean).join(' · ');
  if (context) row.append(node('small', '', context));
  if (place.mapsUrl) {
    const link = node('a', 'muted', msg('Takeout bağlantısını aç'));
    link.href = place.mapsUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    row.append(link);
  }
  const select = node('select');
  select.dataset.takeoutChoice = place.id;
  select.setAttribute('aria-label', msg`${place.name} için eşleşme`);
  select.append(new Option(msg('Şimdilik beklet'), ''));
  if (allowNew) select.append(new Option(msg('Yeni yer olarak ekle'), 'new'));
  for (const [index, candidate] of candidates.entries()) {
    const rating = ratingValue(candidate.rating);
    const note = candidate.note || candidate.sourceNotes[0]?.text || '';
    const description = [candidate.name, candidate.lists.join(', '), candidate.address || candidate.city,
      candidate.sourceCategory, rating === null ? '' : msg`${amount(rating)} puan`,
      note.length > 70 ? `${note.slice(0, 70)}…` : note].filter(Boolean).join(' · ');
    select.append(new Option(`${index + 1}. ${description}`, candidate.id));
  }
  select.value = decision;
  row.append(select);
  return row;
}

function drawTakeoutPreview(focusedId) {
  const { batch, plan } = takeoutDraft;
  const { summary, choices, pending, duplicates } = plan;
  const counts = [msg`${amount(batch.takeout.places.length)} liste kaydı incelendi`];
  if (duplicates) counts.push(msg`${amount(duplicates)} tekrar birleştirildi`);
  if (batch.skipped) counts.push(msg`${amount(batch.skipped)} satır atlandı`);
  if (batch.filtered) counts.push(msg`${amount(batch.filtered)} Haritalar dışı kayıt atlandı`);
  if (plan.forgotten.length) counts.push(msg`${amount(plan.forgotten.length)} silinmiş yer eklenmeyecek`);
  $('takeout-caption').textContent = `${counts.join(' · ')}.`;
  const parts = batch.takeoutParts;
  const missing = [];
  if (parts && !parts.lists) missing.push(msg('Kaydedilen listelerin yok. Takeout’ta Saved (Kaydedilenler) seçeneğini işaretle.'));
  if (parts && !parts.starred && !parts.reviews) missing.push(msg('Yıldızlı yerlerin ve değerlendirmelerin yok. Takeout’ta Maps (your places) seçeneğini de işaretle.'));
  $('takeout-missing').textContent = missing.length ? msg`Bu ZIP’te ${uiLocale === 'en-US' ? missing.join(' ') : missing.join(' ').replace(/^./, letter => letter.toLocaleLowerCase('tr'))} Ardından yeni ZIP’i aynı şekilde seç.` : '';
  $('takeout-missing').hidden = !missing.length;
  for (const field of ['added', 'updated', 'links', 'coordinates', 'addresses']) $(`takeout-${field}`).textContent = amount(summary[field]);
  $('takeout-pending').textContent = amount(pending);
  $('takeout-reviews-field').hidden = !batch.takeout.reviews.length;
  $('takeout-reviews-label').textContent = $('takeout-reviews').checked ?
    msg`Kendi Google değerlendirmelerimi ve eksik konum bilgilerini ekle (${amount(summary.reviews)} değerlendirme)` :
    msg('Kendi Google değerlendirmelerimi ve eksik konum bilgilerini ekle');
  $('takeout-choices').hidden = !choices.length;
  const list = $('takeout-candidates');
  list.replaceChildren(...choices.map(takeoutCandidate));
  if (focusedId) [...list.querySelectorAll('select')].find(select => select.dataset.takeoutChoice === focusedId)?.focus();
  const historyIds = new Set((takeoutDraft.vault.importHistory || []).map(entry => entry.id));
  const canRestoreHistory = batch.importHistory.some(entry => !historyIds.has(entry.id));
  const canApply = Boolean(summary.added || summary.updated || plan.vault.categories.length !== takeoutDraft.vault.categories.length || canRestoreHistory);
  $('takeout-apply').disabled = state.writing || !canApply;
  $('takeout-unchanged').hidden = canApply;
  $('takeout-unchanged').textContent = pending ? msg('Kaydedilecek bir eşleşme seçebilirsin.') :
    batch.takeout.places.length ? msg('Bu dosya arşivindeki kayıtlarla zaten eşleşiyor.') : msg('Değerlendirmelerin için eşleşen yeni bilgi bulunamadı.');
}

function rebuildTakeout(focusedId) {
  const draft = takeoutDraft;
  draft.plan = planTakeout(draft.vault, draft.batch, { decisions: draft.decisions, includeReviews: $('takeout-reviews').checked });
  drawTakeoutPreview(focusedId);
}

function takeoutFeedback(message, issues = []) {
  const feedback = $('takeout-error');
  feedback.replaceChildren(node('p', '', message));
  if (issues.length) feedback.append(issuesList(issues));
  feedback.hidden = !message;
}

const archiveSnapshot = vault => JSON.stringify([vault.places, vault.categories]);

async function openTakeoutPreview(batch, info, signal) {
  const vault = await storage.read();
  signal.throwIfAborted();
  takeoutDraft = { batch, info, vault, snapshot: archiveSnapshot(vault), decisions: new Map() };
  $('takeout-reviews').checked = true;
  rebuildTakeout();
  takeoutFeedback(batch.issues.length ? msg`${amount(batch.issues.length)} dosya okunamadı.` : '', batch.issues);
  $('import-dialog').close();
  $('takeout-dialog').showModal();
}

async function applyTakeout() {
  if (!takeoutDraft || state.writing || $('takeout-apply').disabled) return;
  const draft = takeoutDraft;
  state.writing = true;
  $('takeout-apply').disabled = true;
  let latest;
  try {
    const { summary, pending, matched, duplicates } = draft.plan;
    await updateVault(vault => {
      if (archiveSnapshot(vault) !== draft.snapshot) {
        latest = vault;
        throw new Error(msg('Arşiv güncellendi.'));
      }
      return recordImport(vault, draft.plan.vault, {
        ...draft.info, added: summary.added, updated: summary.updated, reviews: summary.reviews,
        pending, matched, duplicateRows: duplicates, observed: draft.plan.observed, forgottenIds: draft.plan.forgotten,
      }, draft.batch.importHistory);
    }, true);
    state.demo = null;
    resetView();
    render();
    $('takeout-dialog').close();
    const counts = [];
    if (summary.added) counts.push(msg`${amount(summary.added)} yeni yer eklendi`);
    if (summary.updated) counts.push(msg`${amount(summary.updated)} yer tamamlandı`);
    if (pending) counts.push(msg`${amount(pending)} yer bekletildi`);
    if (draft.plan.forgotten.length) counts.push(msg`${amount(draft.plan.forgotten.length)} yer daha önce sildiğin için eklenmedi`);
    let message = counts.length ? `${counts.join(', ')}.` : msg('Takeout arşivi işlendi.');
    const proposal = categoryProposal(draft.plan.observed);
    message += proposal.message + coverageNotice(draft.info.id);
    if (!storage.persistent) message += msg(' Bu oturumu kapatmadan önce JSON yedeği indir.');
    notice(message, draft.batch.issues, Boolean(pending || draft.batch.issues.length || !storage.persistent),
      { canOpenHistory: true, canBackup: backupReminder(), categorize: proposal.scope, restore: draft.plan.forgotten.length ? draft.info.id : '' });
    void runAutoBackup(false);
  } catch (error) {
    if (latest) {
      draft.vault = latest;
      draft.snapshot = archiveSnapshot(latest);
      rebuildTakeout();
      takeoutFeedback(msg('Arşiv bu sırada güncellendi. Yeni özeti kontrol edip tekrar uygula.'));
    } else {
      takeoutFeedback(msg('Arşive yazılamadı.'), [{ name: msg('Kayıt'), message: error.message }]);
    }
  } finally {
    state.writing = false;
    if ($('takeout-dialog').open) drawTakeoutPreview();
    else $('view-title').focus();
  }
}

// Help opens at the part that answers the question asked: getting a Maps list in, or getting a Takeout file.
function showGuide(section) {
  for (const part of ['maps', 'takeout', 'privacy']) $(`${part}-guide`).open = part === section;
  $('help-dialog').showModal();
}

function showDemo() {
  const sample = 'Name,Full address,City,Country,Lists,PlacesVault category,Note\n' +
    msg('Akasya Fırını,Retiro,Madrid,İspanya,Hafta sonu,Yeme içme,Kahvaltı için\n') +
    msg('Çınar Parkı,Retiro,Madrid,İspanya,Hafta sonu,Açık hava,Sabah yürüyüşü\n') +
    msg('Defter Kitabevi,Centro,Madrid,İspanya,Gitmek istediklerim,Alışveriş,\n') +
    msg('Kıyı Bahçesi,Pangrati,Atina,Yunanistan,Atina,Açık hava,\n') +
    msg('Meydan Kahvesi,Koukaki,Atina,Yunanistan,Atina | Gitmek istediklerim,Yeme içme,\n') +
    msg('Terrazas Sergi Alanı,Arganzuela,Madrid,İspanya,Gitmek istediklerim,,Sergi programına bak\n');
  const incoming = parseCsv(sample, msg('Örnek liste.csv'));
  // Fictional positions and dates let the same sample demonstrate maps, nearby plans and rediscovery.
  const samplePositions = [[40.4178, -3.6848, 'bakery'], [40.4159, -3.6842, 'park'], [40.4168, -3.7038, 'bookshop'],
    [37.9713, 23.7448, 'park'], [37.9693, 23.7285, 'cafe'], [40.4054, -3.6967, '']];
  const samplePlaces = incoming.places.map((place, index) => {
    const [latitude, longitude, sourceCategory] = samplePositions[index];
    return { ...place, latitude, longitude, sourceCategory, savedAt: Date.now() - (index + 1) * 35 * 86400000 };
  });
  state.demo = mergeImport(emptyVault(), samplePlaces, []);
  resetView();
  $('notice').hidden = true;
  render();
  $('view-title').scrollIntoView({ block: 'nearest' });
}

function selectedForExport() {
  return exportDraft[$('export-scope').value];
}

function refreshExports() {
  const places = selectedForExport();
  const count = places.filter(hasCoordinates).length;
  // Map formats can only carry places with coordinates, so the cards say how many are left out.
  const mapCopy = purpose => !count ? msg('Bu kapsamda koordinatlı yer yok.') :
    [msg`${amount(count)} yer`, purpose, ...(count < places.length ? [msg`${amount(places.length - count)} yer koordinatsız`] : [])].join(' · ');
  $('export-csv-count').textContent = msg`${amount(places.length)} yer · Excel, Numbers veya Google E-Tablolar`;
  $('export-kml-count').textContent = mapCopy('Google My Maps, Google Earth, Organic Maps');
  $('export-kml').disabled = !count;
  $('export-geo-count').textContent = mapCopy(msg('Harita ve veri araçları'));
  $('export-geo').disabled = !count;
  $('export-gpx-count').textContent = mapCopy(msg('Telefondaki çevrimdışı harita uygulamaları'));
  $('export-gpx').disabled = !count;
  document.querySelector('[data-action="export-csv"]').disabled = !places.length;
  $('export-print-count').textContent = msg`${amount(places.length)} yer · Yazdırma penceresi açılır`;
  $('export-print').disabled = !places.length;
  $('print-notes-field').hidden = !places.some(place => place.note);
}

function openExport() {
  const { places, categories, importHistory } = visibleVault();
  const selected = state.results.filter(place => state.selected.has(place.id));
  exportDraft = { all: places, current: state.results, selected, categories, importHistory, view: $('view-title').textContent };
  const options = [new Option(msg`Tüm arşiv (${amount(places.length)} yer)`, 'all')];
  if (state.results.length !== places.length) options.unshift(new Option(msg`Mevcut görünüm (${amount(state.results.length)} yer)`, 'current'));
  if (selected.length) options.unshift(new Option(msg`Seçili yerler (${amount(selected.length)})`, 'selected'));
  $('export-scope').replaceChildren(...options);
  $('export-scope').value = options[0].value;
  $('print-notes').checked = false;
  $('export-json-count').textContent = msg`${amount(places.length)} yer · Kategoriler, notlar ve geçmişle tam yedek`;
  refreshExports();
  $('export-dialog').showModal();
}

function saveFile(name, mime, content) {
  const link = node('a');
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function openPlan(ids) {
  const places = ids.map(id => visibleVault().places.find(place => place.id === id));
  if (places.some(place => !place)) return false;
  const pair = places.length === 2;
  const url = pair ? walkShareUrl(...places) : placeShareUrl(places[0]);
  if (!url) return false;
  planDraft = { places };
  $('plan-places').textContent = places.map(place => place.name).join(' + ');
  $('plan-map').href = url;
  const positioned = hasCoordinates(places[0]) || /[?&](?:cid|query_place_id)=/.test(url);
  $('plan-map-label').textContent = pair ? msg('Yürüyüş rotasını aç') : positioned ? msg('Haritalar’da aç') : msg('Google Haritalar’da ara');
  $('plan-qr').hidden = false;
  $('plan-qr-error').hidden = true;
  try {
    $('plan-qr').src = planQr(url);
  } catch {
    $('plan-qr').removeAttribute('src');
    $('plan-qr').hidden = true;
    $('plan-qr-error').hidden = false;
  }
  const now = new Date();
  const nextHour = new Date(now.getTime() + 3600000);
  nextHour.setMinutes(0, 0, 0);
  $('plan-time').min = localPlanTime(now);
  $('plan-time').value = localPlanTime(nextHour);
  $('plan-time').removeAttribute('aria-invalid');
  $('plan-duration').value = pair ? '120' : '60';
  $('plan-zone').textContent = msg`Cihaz saat dilimi (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;
  $('plan-status').hidden = true;
  $('plan-dialog').showModal();
  return true;
}

function showPlanStatus(message, invalid = false) {
  $('plan-status').textContent = message;
  $('plan-status').classList.toggle('error', invalid);
  $('plan-status').hidden = false;
}

function downloadPlan(event) {
  event.preventDefault();
  if (!planDraft) return;
  const input = $('plan-time');
  const start = parsePlanTime(input.value);
  if (!start || start.getTime() < Math.floor(Date.now() / 60000) * 60000) {
    input.setAttribute('aria-invalid', 'true');
    showPlanStatus(msg('Geçerli ve gelecekte bir tarih ile saat seç.'), true);
    input.focus();
    return;
  }
  const minutes = Number($('plan-duration').value);
  if (![30, 60, 120, 180].includes(minutes)) {
    showPlanStatus(msg('Geçerli bir süre seç.'), true);
    return;
  }
  try {
    saveFile(`PlacesVault-plan-${input.value.slice(0, 10)}.ics`, 'text/calendar;charset=utf-8', calendarPlan(planDraft.places, start, minutes));
    input.removeAttribute('aria-invalid');
    showPlanStatus(msg('Takvim dosyan hazır. Takvim uygulamanda açıp etkinliği kaydet.'));
  } catch {
    showPlanStatus(msg('Takvim dosyası indirilemedi. Tekrar deneyebilirsin.'), true);
  }
}

function download(extension, mime, content) {
  saveFile(`PlacesVault-${new Date().toISOString().slice(0, 10)}.${extension}`, mime, content);
  $('export-dialog').close();
}

function printPlaces() {
  const places = selectedForExport();
  const scope = $('export-scope').selectedOptions[0].textContent;
  const title = scope.replace(/ \([^)]*\)$/, '');
  const header = node('header', 'printed-header');
  header.append(node('p', 'printed-brand', 'PlacesVault'), node('h1', '', title),
    node('p', 'printed-meta', msg`${amount(places.length)} yer · ${new Intl.DateTimeFormat(uiLocale, { dateStyle: 'medium' }).format(Date.now())}`));
  const withNotes = !$('print-notes-field').hidden && $('print-notes').checked;
  // With more than one category the sheet reads like a trip plan: one numbered list per category, uncategorized last.
  const groups = new Map();
  for (const place of places) groups.set(place.category, [...groups.get(place.category) || [], place]);
  const grouped = groups.size > 1;
  const sections = [...groups].sort(([left], [right]) => !left - !right || collator.compare(left, right)).map(([category, members]) => {
    const list = node('ol', 'printed-list');
    for (const place of members) {
      const row = node('li');
      row.append(node(grouped ? 'h3' : 'h2', '', place.name));
      const address = place.address || [place.city, place.region, place.country].filter(Boolean).join(', ');
      if (address) row.append(node('p', 'printed-address', address));
      const target = mapTarget(place);
      const links = node('p', 'printed-links');
      const google = node('a', '', mapActionLabels[target.kind]);
      google.href = target.url;
      links.append(google);
      if (hasCoordinates(place)) {
        const apple = node('a', '', msg('Apple Haritalar’da aç'));
        apple.href = appleMapsLink(place);
        links.append(' · ', apple);
      }
      row.append(links);
      if (withNotes && place.note) row.append(node('p', 'printed-note', place.note));
      list.append(row);
    }
    if (!grouped) return list;
    const section = node('section', 'printed-group');
    section.append(node('h2', 'printed-category', msg`${categoryText(category) || msg('Kategorisiz')} · ${amount(members.length)} yer`), list);
    return section;
  });
  $('print-sheet').replaceChildren(header, ...sections);
  window.print();
}

function runExport(action) {
  if (!exportDraft) return;
  switch (action) {
    case 'export-csv': download('csv', 'text/csv;charset=utf-8', exportCsv(selectedForExport())); break;
    case 'export-geo': download('geojson', 'application/geo+json', JSON.stringify(exportGeoJson(selectedForExport()), null, 2)); break;
    case 'export-gpx': download('gpx', 'application/gpx+xml', exportGpx(selectedForExport())); break;
    case 'export-kml': {
      // Map apps show the document name as the list name, so it follows the chosen scope.
      const title = { all: 'PlacesVault', current: exportDraft.view, selected: msg('Seçili yerler') }[$('export-scope').value];
      download('kml', 'application/vnd.google-earth.kml+xml', exportKml(selectedForExport(), title));
      break;
    }
    case 'export-print': printPlaces(); break;
    case 'export-json': {
      const { all: places, categories, importHistory } = exportDraft;
      const now = Date.now();
      download('json', 'application/json', backupContent({ places, categories, importHistory }, now));
      if (!state.demo) void noteBackup(now);
      break;
    }
  }
}

const backupReminder = () => storage.persistent && backupState(state.vault).stale && !backupState(state.vault).auto;
const canAutoBackup = () => location.protocol === 'chrome-extension:' && Boolean(globalThis.chrome?.permissions?.request);

function renderBackupStatus() {
  const { lastAt, stale } = backupState(state.vault);
  $('storage-mode').textContent = storage.persistent ? msg('Yalnız bu tarayıcıda') : msg('Geçici oturum');
  $('storage-label').title = storage.persistent ?
    msg('Yerlerin hiçbir sunucuya gönderilmez, yalnız bu tarayıcıda durur. Başka bir bilgisayara ya da tarayıcıya taşımak için yedek indir.') :
    msg('Tarayıcı kalıcı kayıt açamadı. Sayfayı kapatınca yerlerin silinir; önce yedek indir.');
  $('backup-status-detail').textContent = !storage.persistent ? msg('Kapatmadan önce yedek indir') :
    lastAt ? msg`Son yedek ${backupAge(lastAt)}` : msg('Henüz yedek yok');
  $('storage-label').classList.toggle('volatile', !storage.persistent || stale);
}

function renderBackup() {
  const { lastAt, auto, stale } = backupState(state.vault);
  const places = state.vault.places.length;
  $('backup-summary').textContent = lastAt ?
    msg`Son yedek: ${historyDateFormat.format(lastAt)} · ${backupAge(lastAt)}` :
    places ? msg`Henüz yedek yok. ${amount(places)} yer yalnız bu tarayıcıda duruyor.` : msg('Arşivin boş. Yer ekledikten sonra yedek alabilirsin.');
  $('backup-summary').classList.toggle('warning', stale);
  $('backup-now').disabled = state.writing || !places;
  $('auto-backup-field').hidden = !canAutoBackup();
  $('auto-backup').checked = auto;
  renderBackupStatus();
}

function backupError(message) {
  $('backup-error').textContent = message;
  $('backup-error').hidden = !message;
}

function openBackup() {
  if ($('backup-dialog').open) return;
  restoreDraft = null;
  $('restore-confirm').hidden = true;
  backupError('');
  renderBackup();
  $('backup-dialog').showModal();
  $('backup-title').focus();
}

async function noteBackup(now) {
  try {
    await updateVault(vault => recordBackup(vault, now), true);
  } catch {
    notice(msg('Yedek indirildi ama yedek tarihi kaydedilemedi.'), [], true);
  }
  // Archive health counts a missing backup among the things to look at, so it changes with the backup too.
  renderHealth(visibleVault());
  renderBackupStatus();
  if ($('backup-dialog').open) renderBackup();
}

async function backupNow() {
  const now = Date.now();
  saveFile(backupFileName(now), 'application/json', backupContent(state.vault, now));
  await noteBackup(now);
  if (!$('backup-dialog').open) notice(msg('Yedek indirildi. Dosyayı arşivinden ayrı bir yerde sakla.'));
}

// Weekly backups need Chrome's downloads permission, which the person grants from the backup dialog.
async function runAutoBackup(announce) {
  const downloads = globalThis.chrome?.downloads;
  if (!downloads || state.demo || !backupState(state.vault).due) return;
  const now = Date.now();
  const url = URL.createObjectURL(new Blob([backupContent(state.vault, now)], { type: 'application/json' }));
  try {
    await downloads.download({ url, filename: `${backupFolder}/${backupFileName(now)}`, conflictAction: 'uniquify', saveAs: false });
    await noteBackup(now);
    if (announce) notice(msg`Haftalık yedek İndirilenler/${backupFolder} klasörüne kaydedildi.`);
  } catch {
    notice(msg('Haftalık yedek alınamadı. Yedekleme penceresinden elle yedek indirebilirsin.'), [], true);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

async function toggleAutoBackup(event) {
  const enabled = event.target.checked;
  backupError('');
  try {
    // Chrome only shows the permission prompt while the click is still being handled.
    const granted = enabled ? await chrome.permissions.request({ permissions: ['downloads'] }) : true;
    if (!granted) throw new Error(msg('Otomatik yedek için Chrome’un indirme iznine ihtiyaç var.'));
    if (!enabled) void chrome.permissions.remove({ permissions: ['downloads'] }).catch(() => {});
    await updateVault(vault => setAutoBackup(vault, enabled), true);
    renderHealth(visibleVault());
    renderBackup();
    if (enabled) await runAutoBackup(false);
  } catch (error) {
    event.target.checked = !enabled;
    backupError(error.message || msg('Ayar kaydedilemedi.'));
  }
}

const dayFormat = new Intl.DateTimeFormat(uiLocale, { day: 'numeric', month: 'long', year: 'numeric' });

// The backup file comes first; the two ways to use it are then described with what each would change.
async function prepareRestore(file) {
  backupError('');
  $('restore-confirm').hidden = true;
  restoreDraft = null;
  try {
    if (file.size > 24 * 1024 * 1024) throw new Error(msg('Yedek dosyası 24 MB sınırını aşıyor.'));
    const backup = parseJson(await file.text(), file.name);
    if (!backup.backup) throw new Error(msg('Bu dosya bir PlacesVault yedeği değil. İndir menüsünden alınan JSON yedeğini seç.'));
    const vault = state.vault;
    const merged = mergeImport(vault, backup.places, backup.categories, { deleted: deletedPlaces(vault) });
    // Places in the archive that the backup does not have would go with a replacement.
    const newer = mergeImport({ places: backup.places, categories: backup.categories }, vault.places, []).added;
    restoreDraft = { backup, file, added: merged.added };
    $('restore-file').textContent = msg`Yedekte ${amount(backup.places.length)} yer var` +
      `${backup.exportedAt ? ` (${dayFormat.format(backup.exportedAt)})` : ''}.`;
    $('restore-merge-detail').textContent = (merged.added ? msg`${amount(merged.added)} yer eklenir; şu anki yerlerin kalır.` :
      msg('Yedekteki yerlerin hepsi arşivinde; notları ve kategorileri birleşir.')) +
      (merged.forgotten.length ? msg` Sildiğin ${amount(merged.forgotten.length)} yer eklenmez.` : '');
    $('restore-summary').textContent = !vault.places.length ? msg('Yedekteki yerler yüklenir.') :
      msg`${newer ? msg`Sonradan eklenen ${amount(newer)} yer silinir.` : msg('Arşivin yedekteki haline döner.')} Önce şu anki arşivin yedeği iner.`;
    $('restore-merge').checked = true;
    drawRestoreChoice();
    $('restore-confirm').hidden = false;
    $('restore-merge').focus();
  } catch (error) {
    backupError(error.message);
  }
}

function drawRestoreChoice() {
  const replace = $('restore-replace').checked;
  const added = restoreDraft?.added || 0;
  $('restore-apply').textContent = replace ? msg('Arşivi değiştir') : added ? msg`${amount(added)} yeri ekle` : msg('Birleştir');
  $('restore-apply').classList.toggle('danger-strong', replace);
  $('restore-apply').classList.toggle('primary', !replace);
}

function applyRestore() {
  if (!restoreDraft) return;
  if ($('restore-replace').checked) {
    void applyReplace();
    return;
  }
  const { file } = restoreDraft;
  $('backup-dialog').close();
  void importFiles([file]);
}

async function applyReplace() {
  const draft = restoreDraft.backup;
  if (busy()) return;
  state.writing = true;
  $('restore-apply').disabled = true;
  const now = Date.now();
  const previous = state.vault.places.length;
  try {
    if (previous) saveFile(msg`PlacesVault-onceki-arsiv-${new Date(now).toISOString().slice(0, 10)}.json`, 'application/json', backupContent(state.vault, now));
    await updateVault(vault => ({ ...replaceWithBackup(vault, draft), ...recordBackup(vault, now) }), true);
    restoreDraft = null;
    state.demo = null;
    state.selected.clear();
    resetView();
    $('backup-dialog').close();
    render();
    notice(msg`Arşiv yedekteki haline döndü: ${amount(state.vault.places.length)} yer.${previous ? msg(' Önceki arşivin yedeği indirildi.') : ''}`);
  } catch (error) {
    backupError(msg`Arşiv değiştirilemedi. ${error.message}`);
  } finally {
    state.writing = false;
    $('restore-apply').disabled = false;
  }
}

const editableFields = ['name', 'address', 'city', 'category', 'note', 'rating', 'reviewCount'];
const formValue = (form, key) => form.elements.namedItem(key);
const sameValue = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function editablePlace(place) {
  const fields = Object.fromEntries(editableFields.map(key => [key, place[key] || '']));
  return {
    ...fields, mapsUrl: mapsLink(place.mapsUrl) || directMapLink(place), personalTags: place.personalTags || [],
    visitStatus: visitStatusValue(place.visitStatus),
  };
}

// Appending a suggested tag must not split an imported tag containing a
// comma or a vertical bar. Keep an untouched prefix as the original array.
function draftTags(tags, initial) {
  const prefix = initial.join(', ');
  if (tags === prefix) return initial;
  if (prefix && tags.startsWith(prefix + ', ')) return uniqueLabels([...initial, ...personalTagsValue(tags.slice(prefix.length + 2))]);
  return personalTagsValue(tags);
}

function placeFormFields(form, initial) {
  const fields = Object.fromEntries(editableFields.map(key => [key, formValue(form, key).value.trim()]));
  const tags = formValue(form, 'personalTags').value;
  return {
    ...fields, category: categoryValue(fields.category), mapsUrl: formValue(form, 'mapsUrl').value.trim(),
    personalTags: draftTags(tags, initial.personalTags),
    visitStatus: visitStatusValue(formValue(form, 'visitStatus').value),
  };
}

function sourceDetails(place) {
  const rating = ratingValue(place.rating);
  const reviews = reviewCountValue(place.reviewCount);
  const myReview = place.myReview;
  const target = mapTarget(place);
  const facts = [
    [msg('Kaynak listeler'), place.lists.join(', ')], [msg('Kaynak etiketleri'), place.tags.join(', ')], [msg('Google kategorisi'), place.originalSourceCategory || place.sourceCategory],
    [msg('Türün kaynağı'), { list: msg('Haritalar listesi'), details: msg('Haritalar ayrıntı paneli') }[place.categoryLabelSource]],
    [msg('Haritalar’daki durum'), sourceStatusLabels[place.sourceStatus]],
    [msg('Bölge'), place.region], [msg('Ülke'), place.country], [msg('Google puanı'), rating === null ? place.rating : `${amount(rating)} / 5`],
    [msg('Yorum sayısı'), reviews === null ? place.reviewCount : amount(reviews)],
    [msg('Benim Google puanım'), myReview?.rating == null ? '' : `${amount(myReview.rating)} / 5`],
    [msg('Benim Google yorumum'), myReview?.text], [msg('Değerlendirme tarihi'), myReview?.date],
    [msg('Telefon'), place.phone], [msg('Saatler'), place.hours], [msg('Kaynak tarihi'), place.published],
    [msg('Google’a kaydedildi'), place.savedAt ? historyDateFormat.format(place.savedAt) : ''],
    [msg('Arşive eklendi'), place.addedAt ? historyDateFormat.format(place.addedAt) : ''], ['Place ID', place.placeId],
    [msg('Koordinat'), place.latitude === null ? '' : `${place.latitude}, ${place.longitude}`],
    [msg('Kaynak notları'), place.sourceNotes.map(note => note.list ? `${note.list}: ${note.text}` : note.text).join('\n')],
    [msg('Web sitesi'), place.website || (!mapsLink(place.mapsUrl) ? safeLink(place.mapsUrl) : ''), msg('Siteyi aç')],
    [msg('Fotoğraf'), place.photoUrl, msg('Fotoğrafı aç')],
    [msg('Google Haritalar'), target.url, mapActionLabels[target.kind]],
  ];
  const details = $('source-details');
  details.replaceChildren();
  for (const [label, value, linkText] of facts) {
    if (!value) continue;
    const detail = node('dd', '', linkText ? '' : value);
    if (linkText) {
      const link = node('a', '', linkText);
      link.href = value;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      detail.append(link);
    }
    details.append(node('dt', '', label), detail);
  }
}

// Suggestions only edit the draft. The existing Save, Cancel and cross-tab
// conflict checks apply to these tags just as they do to hand-written ones.
function renderTagSuggestions() {
  const box = $('tag-suggestions');
  const form = $('place-form');
  const input = formValue(form, 'personalTags');
  const place = { ...state.editing, name: formValue(form, 'name').value, personalTags: draftTags(input.value, state.editing.personalTags || []) };
  const reasons = { type: msg('Yer türünden'), name: msg('Yer adından'), personal: msg('Önceki etiketlerinden') };
  box.replaceChildren();
  for (const { label, reason } of tagSuggestions(place, visibleVault().places, uiLocale)) {
    const next = input.value.trim() ? input.value.trim().replace(/[,|]+$/u, '') + ', ' + label : label;
    if (next.length > input.maxLength) continue;
    const button = node('button', 'tag-suggestion', '+ ' + label);
    button.type = 'button';
    button.title = reasons[reason];
    button.setAttribute('aria-label', msg`${label} etiketini ekle. ${reasons[reason]}.`);
    button.addEventListener('click', () => {
      input.value = next;
      input.focus();
      renderTagSuggestions();
    });
    box.append(button);
  }
  box.hidden = !box.childElementCount;
}

function editPlace(id, draft) {
  const place = id ? visibleVault().places.find(item => item.id === id) : null;
  if (id && !place) return;
  state.editing = place || { category: state.view.type === 'category' ? state.view.name : '', ...draft };
  const initial = editablePlace(state.editing);
  const form = $('place-form');
  for (const [key, value] of Object.entries(initial)) {
    formValue(form, key).value = key === 'personalTags' ? value.join(', ') : key === 'category' ? categoryText(value) : value;
  }
  for (const field of ['name', 'mapsUrl', 'rating', 'reviewCount']) formValue(form, field).removeAttribute('aria-invalid');
  $('place-title').textContent = place ? msg('Yeri düzenle') : msg('Yeni yer');
  $('place-link-details').open = !place || !directMapLink(place);
  $('delete-place').hidden = !place;
  $('place-nearby').hidden = !hasCoordinates(place);
  $('place-links').hidden = !place;
  $('place-error').hidden = true;
  $('place-details').hidden = !place;
  $('place-metrics').hidden = !place;
  $('place-metrics').open = false;
  $('place-metrics-feedback').hidden = true;
  $('place-address').open = Boolean(initial.address || initial.city);
  $('place-details').open = Boolean(place?.sourceNotes.length);
  if (place) {
    sourceDetails(place);
    const target = mapTarget(place);
    $('place-metrics-link').href = target.url;
    $('place-metrics-link').textContent = mapActionLabels[target.kind];
    $('place-map-link').href = target.url;
    $('place-map-text').textContent = mapActionLabels[target.kind];
  }
  renderTagSuggestions();
  $('place-dialog').showModal();
  formValue(form, 'name').focus();
}

function showNearby() {
  const origin = state.editing;
  if (!origin?.id || !hasCoordinates(origin)) return;
  closeDialog($('place-dialog'), () => openNearby(origin));
}

function openNearby(origin) {
  state.view = { type: 'nearby', originId: origin.id, name: msg`${origin.name} çevresi`, radius: 5 };
  state.sort = 'distance';
  resetFilters();
  pushRoute = true;
  render();
  $('view-title').focus();
}

async function openQuickAddFromLink() {
  if (location.protocol !== 'chrome-extension:' || !location.hash.startsWith(quickAddHash)) return;
  const token = location.hash.slice(quickAddHash.length);
  if (!/^[\da-f-]{36}$/i.test(token)) return;
  const key = `${quickAddPrefix}${token}`;
  try {
    const values = await chrome.storage.session.get(key);
    const draft = values[key];
    if (location.hash !== `${quickAddHash}${token}`) return;
    if (!draft || draft.expires < Date.now()) {
      notice(msg('Yer taslağının süresi geçti. Seçili yeri yeniden ekleyebilirsin.'), [], true);
      return;
    }
    quickAddToken = token;
    editPlace('', { name: draft.name, mapsUrl: draft.mapsUrl });
  } catch {
    notice(msg('Yer taslağı açılamadı. Yer ekle düğmesiyle devam edebilirsin.'), [], true);
  }
}

function finishQuickAdd() {
  if (!quickAddToken) return;
  const token = quickAddToken;
  quickAddToken = undefined;
  if (location.hash === `${quickAddHash}${token}`) {
    const url = new URL(location.href);
    url.hash = currentRoute();
    history.replaceState(history.state, '', url.href);
  }
  void chrome.storage.session.remove(`${quickAddPrefix}${token}`).catch(() => {});
}

function pasteRatingLine(event) {
  const values = parseRatingLine(event.clipboardData?.getData('text/plain'));
  if (!values) return;
  event.preventDefault();
  for (const [field, value] of Object.entries(values)) {
    const input = formValue(event.currentTarget.form, field);
    input.value = value;
    input.removeAttribute('aria-invalid');
  }
  $('place-error').hidden = true;
  $('place-metrics-feedback').textContent = msg('Değerler dolduruldu. Kontrol edip Kaydet’e tıkla.');
  $('place-metrics-feedback').hidden = false;
}

async function submitChange(dialog, change, completed) {
  if (state.writing || state.importBusy) return;
  const submit = $(`${dialog}-save`);
  const feedback = $(`${dialog}-error`);
  state.writing = true;
  submit.disabled = true;
  feedback.hidden = true;
  try {
    await updateVault(change);
    $(`${dialog}-dialog`).close();
    completed();
    render();
    if (document.activeElement === document.body) $('view-title').focus();
  } catch (error) {
    feedback.textContent = error.message || msg('Değişiklik arşive kaydedilemedi.');
    feedback.hidden = false;
  } finally {
    state.writing = false;
    submit.disabled = false;
  }
}

function savePlace(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const edited = state.editing;
  if (!edited) return;
  const initial = editablePlace(edited);
  const fields = placeFormFields(form, initial);
  if (!fields.name || (fields.mapsUrl && !mapsLink(fields.mapsUrl))) {
    const invalidField = !fields.name ? 'name' : 'mapsUrl';
    $('place-error').textContent = !fields.name ? msg('Yer adını gir.') : msg('Google Haritalar’dan geçerli bir bağlantı yapıştır.');
    $('place-error').hidden = false;
    if (invalidField === 'mapsUrl') $('place-link-details').open = true;
    formValue(form, invalidField).setAttribute('aria-invalid', 'true');
    formValue(form, invalidField).focus();
    return;
  }
  fields.mapsUrl = mapsLink(fields.mapsUrl);
  for (const [field, parse, message] of [
    ['rating', ratingValue, msg('Google puanını 1 ile 5 arasında gir. Örneğin 4,7.')],
    ['reviewCount', reviewCountValue, msg('Yorum sayısını 0 veya daha büyük bir tam sayı olarak gir.')],
  ]) {
    if (!fields[field] || fields[field] === initial[field]) continue;
    const value = parse(fields[field]);
    if (value === null) {
      const input = formValue(form, field);
      $('place-metrics').open = true;
      $('place-error').textContent = message;
      $('place-error').hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    fields[field] = String(value);
  }
  if (!edited.id) {
    const place = makePlace(fields);
    const keys = googlePlaceKeys(place);
    void submitChange('place', vault => {
      const alreadySaved = place.mapsUrl && vault.places.some(item => {
        if (mapsLink(item.mapsUrl) === place.mapsUrl) return true;
        const existing = googlePlaceKeys(item);
        return compatiblePlaceKeys(keys, existing) && keys.some(key => existing.includes(key));
      });
      if (alreadySaved) throw new Error(msg('Bu yer arşivinde zaten var. Adıyla arayarak mevcut kaydı düzenleyebilirsin.'));
      const category = vault.categories.find(name => sameLabel(name, place.category)) || place.category;
      const { places, categories } = mergeImport(vault, [{ ...place, category }], []);
      return { places, categories, deleted: forgetDeletion(vault, place) };
    }, () => {
      resetView();
      notice(msg('Yer arşive eklendi.'));
    });
    return;
  }
  const changed = Object.fromEntries(Object.entries(fields).filter(([key, value]) => !sameValue(value, initial[key])));
  void submitChange('place', vault => {
    const previous = vault.places.find(place => place.id === edited.id);
    if (!previous) throw new Error(msg('Bu yer başka bir sekmede silindi.'));
    const latest = editablePlace(previous);
    if (Object.entries(changed).some(([key, value]) => !sameValue(latest[key], initial[key]) && !sameValue(latest[key], value))) {
      throw new Error(msg('Düzenlediğin alanlardan biri başka bir sekmede değişti. Güncel kaydı görmek için yeri tekrar aç.'));
    }
    const updated = {
      ...(Object.hasOwn(changed, 'category') ? setManualCategory(previous, changed.category) : previous),
      ...changed,
    };
    if (changed.mapsUrl) {
      const location = makePlace({ name: updated.name, mapsUrl: changed.mapsUrl });
      if (!compatiblePlaceKeys(googlePlaceKeys(previous), googlePlaceKeys(location))) {
        throw new Error(msg('Bu bağlantı farklı bir Google Haritalar yerine ait.'));
      }
      const locationKeys = googlePlaceKeys(location);
      if (vault.places.some(other => other.id !== updated.id &&
        locationKeys.some(key => googlePlaceKeys(other).includes(key)))) {
        throw new Error(msg('Bu Haritalar bağlantısı arşivinde başka bir yere kayıtlı.'));
      }
      if (updated.latitude === null) {
        updated.latitude = location.latitude;
        updated.longitude = location.longitude;
      }
      if (!mapsLink(previous.mapsUrl)) updated.website ||= safeLink(previous.mapsUrl);
    }
    if (!updated.personalTags?.length) delete updated.personalTags;
    if (!updated.visitStatus) delete updated.visitStatus;
    updated.category = vault.categories.find(name => sameLabel(name, updated.category)) || updated.category;
    return {
      places: vault.places.map(place => place.id === updated.id ? updated : place),
      categories: uniqueLabels([...vault.categories, updated.category]),
    };
  }, () => notice(msg('Yer kaydedildi.')));
}

// Deleting can be undone from the notice, so one place goes at once; several at a time are confirmed first.
const busy = () => state.writing || state.importBusy;

async function removePlaces(ids, fromDialog = false) {
  if (busy()) return;
  if (ids.size > 1 && !await ask(msg`${amount(ids.size)} yer silinsin mi?`,
    msg('Yerler arşivden çıkar ve Google listelerini yeniden aktarınca geri gelmez. Bildirimdeki Geri al ile vazgeçebilirsin.'), msg('Sil'))) return;
  const demo = state.demo !== null;
  let removed;
  const change = vault => {
    const result = deletePlaces(vault, ids);
    if (!result.removed.length) throw new Error(msg('Bu yer başka bir sekmede silindi.'));
    removed = result.removed;
    return result.vault;
  };
  const completed = () => {
    for (const id of ids) state.selected.delete(id);
    notice(removed.length === 1 ? msg('Yer silindi. Listeyi yeniden aktarınca geri gelmez.') :
      msg`${amount(removed.length)} yer silindi. Listeleri yeniden aktarınca geri gelmezler.`, [], false, { deleted: { places: removed, demo } });
  };
  if (fromDialog) return void submitChange('place', change, completed);
  const row = document.activeElement?.closest('#places-body tr');
  const position = row ? [...$('places-body').children].indexOf(row) : -1;
  await writeChange(change, completed, msg('Yer silinemedi.'));
  if (removed) focusAfterDelete(position);
}

// Keyboard and screen reader users keep their place: the row that moved up, or the notice's undo after several.
function focusAfterDelete(position) {
  const rows = [...$('places-body').children];
  const target = position < 0 ? $('notice').querySelector('[data-action="undo-delete"]') :
    rows[Math.min(position, rows.length - 1)]?.querySelector('.row-delete') || $('search');
  target.focus();
}

// Changes made from the list itself report a failure in the notice area.
async function writeChange(change, completed, failure) {
  state.writing = true;
  try {
    await updateVault(change);
    completed();
    render();
  } catch (error) {
    notice(failure, [{ name: msg('Kayıt'), message: error.message }], true);
  } finally {
    state.writing = false;
  }
}

function removeFromCategory() {
  const category = state.view.name;
  const selected = new Set(state.selected);
  if (busy() || state.view.type !== 'category' || !selected.size) return;
  let removed = 0;
  void writeChange(vault => ({
    places: vault.places.map(place => {
      if (!selected.has(place.id) || !sameLabel(place.category, category)) return place;
      removed += 1;
      return setManualCategory(place, '');
    }),
  }), () => {
    state.selected.clear();
    notice(msg`${amount(removed)} yer ${categoryText(category)} kategorisinden çıkarıldı. Yerler arşivinde kategorisiz olarak duruyor.`);
  }, msg('Kategori değiştirilemedi.'));
}

async function undoDelete() {
  const removed = undoDeletion;
  if (!removed || removed.demo !== (state.demo !== null) || state.writing || state.importBusy) return;
  state.writing = true;
  try {
    await updateVault(vault => restorePlaces(vault, removed.places));
    notice(removed.places.length === 1 ? msg('Yer arşive geri eklendi.') : msg`${amount(removed.places.length)} yer arşive geri eklendi.`);
    render();
  } catch (error) {
    notice(msg('Yer geri eklenemedi.'), [{ name: msg('Kayıt'), message: error.message }], true, { deleted: removed });
  } finally {
    state.writing = false;
    $('notice').querySelector('button')?.focus();
  }
}

// Brings back the places an import left out because they had been deleted.
async function restoreForgotten(id) {
  const ids = state.vault.importHistory?.find(entry => entry.id === id)?.forgottenIds || [];
  if (!ids.length || busy()) return;
  state.writing = true;
  let restored = 0;
  try {
    await updateVault(vault => {
      const result = restoreDeleted(vault, ids);
      restored = result.places.length - vault.places.length;
      return result;
    }, true);
    state.demo = null;
    render();
    if ($('history-dialog').open) renderHistory();
    notice(restored ? msg`${amount(restored)} yer geri getirildi.` : msg('Bu yerler zaten arşivinde.'));
  } catch (error) {
    notice(msg('Yerler geri getirilemedi.'), [{ name: msg('Kayıt'), message: error.message }], true);
  } finally {
    state.writing = false;
  }
}

// The Kategorilere ayır preview. Categories read from Google types come ticked, one row each, with a few of their
// places and a name the person can change. Guesses from names and lists wait unticked under "Kontrol etmen gerekenler",
// grouped the same way, where single places can be left out. Nothing is written until the person applies it.
// An AI assistant's answer opens the same preview: its categories for uncategorized places come ticked, and the
// places whose category it would change wait unticked apart from them.
function openSuggestions(ids = null, ai = null) {
  if (busy() || $('suggestions-dialog').open) return;
  const vault = visibleVault();
  suggestionDraft = ai ? { groups: ai.plan.groups, guesses: ai.plan.changes, from: ai.plan.from } : categoryPlan(vault, ids || undefined, uiLocale);
  const { groups, guesses } = suggestionDraft;
  const pool = suggestionDraft.considered;
  const suggested = planCount(suggestionDraft) + guessCount(suggestionDraft);
  const editHint = msg('Düzenlemek için kategori adına tıkla.');
  const share = suggested === pool ? msg('hepsi') : msg`${amount(suggested)} tanesi`;
  $('suggestions-caption').textContent = ai ? `${aiReport(ai)} ${editHint}` : suggested ?
    msg`${ids ? msg('Son eklenen') : msg('Kategorisiz')} ${amount(pool)} yerin ${share} için öneri bulundu. ${editHint}` :
    msg('Şu an önerilecek bir kategori yok.');
  $('suggestions-title').textContent = ai ? msg('Yapay zekanın önerileri') : msg('Kategorilere ayır');
  $('suggestions-ai-back').hidden = !ai;
  $('suggestions-ai-back-label').textContent = msg('Yapay zekanın cevabı');
  $('unsure-title-text').textContent = ai ? msg('Kategorisi değişecekler') : msg('Kontrol etmen gerekenler');
  $('unsure-hint').textContent = ai ? msg('Bu yerlerin zaten bir kategorisi var. Yapay zekanın önerisini doğru bulduklarını işaretle.') :
    msg('Bu tahminler yer adına, adrese, listelere veya önceki seçimlerine dayanıyor. Doğru bulduklarını işaretle.');
  $('suggestions-close').textContent = suggested ? msg('Vazgeç') : msg('Kapat');
  $('suggestions-error').hidden = true;
  $('suggestions-save').hidden = !suggested;
  const named = new Set(groups.map(group => group.key));
  // A large pasted answer or a crowded archive must not create dozens of categories in one click.
  const available = Math.max(0, builtInCategories.length - vault.categories.length);
  const extra = new Set(groups.filter(group => group.isNew).slice(available));
  $('category-limit-hint').hidden = !extra.size;
  $('suggestions-list').replaceChildren(...groups.map(group => suggestionRow(group, false, true, false, !extra.has(group))));
  $('suggestions-unsure').hidden = !guesses.length;
  $('unsure-count').textContent = amount(guessCount(suggestionDraft));
  $('unsure-list').replaceChildren(...guesses.map(group => suggestionRow(group, true, !named.has(group.key), Boolean(ai))));
  updateSuggestionTotal();
  $('suggestions-dialog').showModal();
  $('suggestions-title').focus();
}

// One category row. Its checkbox stands for all of its places: ticked when every place is chosen,
// mixed when only some are, empty when none are. A group with several places lists them with their own checkboxes.
// A row of places an AI answer would move says where each one is now.
function suggestionRow(group, guess, editable, moving = false, checked = !guess) {
  const detail = place => moving ? msg`Şu an: ${categoryText(place.category)}` : place.sourceCategory;
  const row = node('li', 'suggestion-group');
  const section = guess ? 'guess' : 'plan';
  row.dataset.group = `${section}:${group.key}`;
  const heading = node('div', 'suggestion-choice');
  const checkbox = node('input');
  checkbox.type = 'checkbox';
  checkbox.checked = checked;
  checkbox.dataset.groupCheck = section;
  checkbox.setAttribute('aria-label', msg`${categoryText(group.name)} kategorisini uygula`);
  heading.append(checkbox, categoryMark(group.name));
  if (editable) {
    const name = node('input', 'suggestion-name');
    name.type = 'text';
    name.value = categoryText(group.name);
    name.maxLength = 60;
    name.dataset.planName = group.key;
    name.setAttribute('aria-label', msg`${categoryText(group.name)} için kategori adı`);
    heading.append(name);
  } else {
    const name = node('strong', 'suggestion-label', categoryText(group.name));
    name.dataset.nameFor = group.key;
    heading.append(name);
  }
  if (group.isNew) heading.append(node('span', 'new-label', msg('Yeni')));
  heading.append(node('span', 'muted suggestion-count', msg`${amount(group.places.length)} yer`));
  const sample = group.places.slice(0, 3).map(place => moving ? msg`${place.name} (şu an ${categoryText(place.category)})` : place.name).join(', ');
  const more = group.places.length - 3;
  row.append(heading, node('p', 'muted suggestion-sample', more > 0 ? msg`${sample} ve ${amount(more)} yer daha` : sample));
  if (group.places.some(place => suggestionDraft.learnedIds?.has(place.id))) {
    row.append(node('small', 'learned-note', msg('Önceki onaylarından öğrenildi')));
  }
  const list = node('ul', 'suggestion-names');
  for (const place of group.places) {
    const item = node('li');
    const pick = node('input');
    pick.type = 'checkbox';
    pick.checked = checked;
    pick.dataset.placeCheck = place.id;
    const label = node('label', 'check-label');
    label.append(pick, document.createTextNode(place.name));
    item.append(label);
    if (detail(place)) item.append(node('small', 'muted', detail(place)));
    list.append(item);
  }
  // A single place needs no second checkbox: the row's own one is that place.
  if (group.places.length > 1) {
    const details = node('details');
    details.append(node('summary', '', msg('Yerleri tek tek seç')), list);
    row.append(details);
  } else {
    list.hidden = true;
    row.append(list);
  }
  return row;
}

// Keeps a row's checkbox in step with its places after either one changes.
function syncSuggestionGroup(row, fromGroup) {
  const group = row.querySelector('[data-group-check]');
  const picks = [...row.querySelectorAll('[data-place-check]')];
  if (fromGroup) for (const pick of picks) pick.checked = group.checked;
  const chosen = picks.filter(pick => pick.checked).length;
  group.checked = chosen === picks.length;
  group.indeterminate = chosen > 0 && chosen < picks.length;
}

// The chosen places, each with the category name it gets. Places left unticked stay as they are and are proposed again.
function suggestionChoices() {
  const dialog = $('suggestions-dialog');
  const names = new Map([...dialog.querySelectorAll('[data-plan-name]')].map(input => [input.dataset.planName, input.value.trim()]));
  const assignments = new Map();
  for (const row of dialog.querySelectorAll('[data-group]')) {
    const key = row.dataset.group.slice(row.dataset.group.indexOf(':') + 1);
    for (const pick of row.querySelectorAll('[data-place-check]:checked')) assignments.set(pick.dataset.placeCheck, categoryValue(names.get(key)));
  }
  return { names, assignments };
}

function updateSuggestionTotal(event) {
  const dialog = $('suggestions-dialog');
  const target = event?.target;
  const row = target?.closest('[data-group]');
  if (row && (target.dataset.groupCheck || target.dataset.placeCheck)) syncSuggestionGroup(row, Boolean(target.dataset.groupCheck));
  if (!suggestionDraft) return;
  if (target) $('suggestions-error').hidden = true;
  const { names, assignments } = suggestionChoices();
  for (const label of dialog.querySelectorAll('[data-name-for]')) label.textContent = names.get(label.dataset.nameFor) || '…';
  $('suggestions-save').textContent = assignments.size ? msg`Seçilenleri onayla (${amount(assignments.size)})` : msg('Seçilenleri onayla');
  $('suggestions-save').disabled = state.writing || !assignments.size;
}

function saveSuggestions() {
  const button = $('suggestions-save');
  if (!suggestionDraft || button.disabled || button.hidden) return;
  const { assignments } = suggestionChoices();
  if ([...assignments.values()].some(name => !name)) {
    $('suggestions-error').textContent = msg('Kategori adı boş kalamaz.');
    $('suggestions-error').hidden = false;
    [...$('suggestions-dialog').querySelectorAll('[data-plan-name]')].find(input => !input.value.trim())?.focus();
    return;
  }
  const demo = state.demo !== null;
  if (suggestionDraft.from) {
    saveAiSuggestions(assignments, demo);
    return;
  }
  let result;
  const proposed = new Map();
  for (const group of [...suggestionDraft.groups, ...suggestionDraft.guesses]) {
    for (const place of group.places) proposed.set(place.id, group.name);
  }
  void submitChange('suggestions', vault => (result = applyCategoryPlan(vault, assignments, proposed)).vault, () => {
    const { applied, created } = result;
    if (!applied.size) {
      notice(msg('Seçtiğin yerler bu arada kategorilendiği için bir şey değişmedi.'));
      return;
    }
    const categories = new Set([...applied.values()].map(fold)).size;
    const opened = created.length ? msg` ${amount(created.length)} yeni kategori açıldı.` : '';
    notice(msg`${amount(applied.size)} yer ${amount(categories)} kategoriye ayrıldı.${opened}`, [], false, { categorized: { applied, created, demo } });
  });
}

function saveAiSuggestions(assignments, demo) {
  const { from } = suggestionDraft;
  let result;
  void submitChange('suggestions', vault => (result = applyAiAnswers(vault, assignments, from)).vault, () => {
    const { applied, created, previous } = result;
    if (!applied.size) {
      notice(msg('Seçtiğin yerlerin kategorisi bu arada değiştiği için bir şey değişmedi.'));
      return;
    }
    const categories = new Set([...applied.values()].map(fold)).size;
    const changed = [...applied.keys()].filter(id => previous.get(id).category).length;
    const opened = created.length ? msg` ${amount(created.length)} yeni kategori açıldı.` : '';
    const moved = changed ? msg` ${amount(changed)} yerin kategorisi değişti.` : '';
    // The answer is used up; the next part's answer goes into an empty box.
    $('ai-answer').value = '';
    notice(msg`${amount(applied.size)} yer ${amount(categories)} kategoriye ayrıldı.${opened}${moved}`, [], false,
      { categorized: { applied, created, previous, demo } });
  });
}

// What the preview read from an answer, and what it passed over.
function aiReport({ read, plan }) {
  const notes = [
    read.unsure && msg`${amount(read.unsure)} yer için emin değil`,
    plan.same && msg`${amount(plan.same)} yer zaten aynı kategoride`,
    read.unknown && msg`${amount(read.unknown)} kod bu arşivde yok`,
    read.repeated && msg`${amount(read.repeated)} yer için ikinci bir cevap var, ilki alındı`,
  ].filter(Boolean);
  return msg`Cevaptan ${amount(read.answers.size)} yerin kategorisi okundu${notes.length ? ` (${notes.join('; ')})` : ''}.`;
}

// Copy and paste: the prompt goes to the person's own assistant, and its answer comes back into the preview.
function openAi(keepScope = false) {
  if (busy() || $('ai-dialog').open) return;
  const { uncategorized, all } = aiCounts();
  $('ai-scope-uncategorized').disabled = !uncategorized;
  $('ai-scope-uncategorized-text').textContent = msg`Kategorisiz yerler (${amount(uncategorized)})`;
  $('ai-scope-all-text').textContent = msg`Tüm yerler (${amount(all)})`;
  if (!keepScope || !uncategorized) aiState.scope = uncategorized ? 'uncategorized' : 'all';
  $(`ai-scope-${aiState.scope}`).checked = true;
  $('ai-error').hidden = true;
  renderAiParts();
  describeAiAnswer();
  $('ai-dialog').showModal();
  $('ai-title').focus();
}

function renderAiParts() {
  const { places, parts } = aiPromptParts(visibleVault(), aiState.scope);
  aiState.parts = parts;
  const size = Math.ceil(places.length / parts.length);
  $('ai-parts').replaceChildren(...parts.map((part, index) => {
    const button = node('button', 'button secondary');
    button.type = 'button';
    button.dataset.action = 'copy-ai-prompt';
    button.dataset.part = String(index);
    const count = amount(Math.min(size, places.length - index * size));
    button.append(icon('file'), parts.length === 1 ? msg` İstemi kopyala · ${count} yer` : msg` Bölüm ${index + 1} · ${count} yer`);
    return button;
  }));
  $('ai-prompt').value = parts[0];
  $('ai-copy-status').textContent = parts.length > 1 ?
    msg`${amount(places.length)} yer ${amount(parts.length)} bölüme ayrıldı; her bölümü ayrı bir mesajla gönder.` : '';
  // The rules' own proposals cost nothing to apply, so they are offered first.
  const suggested = aiState.scope === 'uncategorized' ? suggestedCount() : 0;
  $('ai-magic').hidden = !suggested;
  $('ai-magic-text').textContent = msg`Kategorilere ayır ${amount(suggested)} yer için öneri hazırladı; önce onları ayırırsan yapay zekaya daha az yer gider.`;
  $('ai-privacy').textContent = msg`Yapay zekaya yalnızca yer adı, Google türü, şehir ve ülke${aiState.scope === 'all' ? msg(' ile şu anki kategori') : ''} gider. ` +
    msg('Notların, adreslerin ve konumların gitmez.');
}

async function copyAiPrompt(index) {
  const text = aiState.parts[index];
  $('ai-prompt').value = text;
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // Some pages may not use the clipboard directly; the selected text can still be copied the older way, or by hand.
    $('ai-prompt-details').open = true;
    $('ai-prompt').select();
    copied = document.execCommand?.('copy') === true;
  }
  const label = aiState.parts.length > 1 ? msg`Bölüm ${index + 1}` : msg('İstem');
  $('ai-copy-status').textContent = copied ? msg`${label} kopyalandı. Yapay zeka sohbetine yapıştır, gelen cevabı aşağıya yapıştır.` :
    msg('Kopyalanamadı. Aşağıdaki metni seçip kendin kopyala.');
}

// Says, as the answer is pasted, how many places it covers, so the next step is clear before the button is pressed.
function describeAiAnswer() {
  const text = $('ai-answer').value;
  const hint = $('ai-answer-hint');
  $('ai-error').hidden = true;
  const count = text.trim() ? readAiAnswer(text, visibleVault()).answers.size : 0;
  hint.textContent = !text.trim() ? msg('Birden çok bölüm varsa cevapları alt alta yapıştırabilirsin.') :
    count ? msg`${amount(count)} yerin kategorisi okundu. Önizlemede kontrol edip uygula.` :
    msg('Henüz “kod | kategori” satırı bulunamadı. Cevabın tamamını yapıştır.');
  hint.classList.toggle('is-ready', Boolean(count));
}

function readAi() {
  const vault = visibleVault();
  const text = $('ai-answer').value;
  const read = readAiAnswer(text, vault);
  const plan = aiPlan(vault, read.answers);
  if (!plan.groups.length && !plan.changes.length) {
    $('ai-error').textContent = !text.trim() ? msg('Önce yapay zekanın cevabını yapıştır.') :
      read.answers.size ? msg`Cevaptaki ${amount(plan.same)} yer zaten bu kategorilerde; değişecek bir şey yok.` :
      read.unknown ? msg('Cevaptaki kodlar bu arşivdeki yerlerle eşleşmedi. İstemi bu arşivden kopyaladığından emin ol.') :
      read.unsure ? msg('Yapay zeka bu yerlerin hiçbirinden emin olmadığını söyledi.') :
      msg('Cevapta “kod | kategori” satırı bulunamadı. Yapay zekanın cevabının tamamını yapıştır.');
    $('ai-error').hidden = false;
    $('ai-answer').focus();
    return;
  }
  $('ai-dialog').close();
  openSuggestions(null, { plan, read });
}

// A source list can go on its own, its places staying in the archive without it, or together with the places that
// are in no other list. Places that other lists also hold always stay.
function listMembers(vault, name) {
  const places = vault.places.filter(place => place.lists.some(list => sameLabel(list, name)));
  return { places, only: places.filter(place => place.lists.every(list => sameLabel(list, name))) };
}

function openListRemoval() {
  if (busy() || state.view.type !== 'list' || $('list-dialog').open) return;
  const name = state.listTarget = state.view.name;
  const { places, only } = listMembers(visibleVault(), name);
  const shared = places.length - only.length;
  $('list-caption').textContent = msg`“${name}” listesinde ${amount(places.length)} yer var. Yerlere ne olsun?`;
  $('list-keep-detail').textContent = msg`${amount(places.length)} yer arşivinde kalır; yalnız bu listede olduklarını gösteren bilgi silinir.`;
  $('list-delete-detail').textContent = only.length ?
    msg`Yalnız bu listede olan ${amount(only.length)} yer arşivden silinir${shared ? msg`; başka listelerde de olan ${amount(shared)} yer kalır` : ''}. ` +
      msg('Listeyi yeniden aktarırsan silinen yerler geri gelmez.') :
    msg('Bu listedeki yerlerin hepsi başka listelerde de var; silinecek yer yok.');
  $('list-delete').disabled = !only.length;
  $('list-keep').checked = true;
  $('list-error').hidden = true;
  updateListRemoval();
  $('list-dialog').showModal();
  $('list-title').focus();
}

function updateListRemoval() {
  const removing = $('list-delete').checked;
  const { only } = listMembers(visibleVault(), state.listTarget);
  $('list-save').textContent = removing ? msg`Listeyi ve ${amount(only.length)} yeri sil` : msg('Listeyi kaldır');
  $('list-save').classList.toggle('danger', removing);
  $('list-save').classList.toggle('primary', !removing);
}

function saveListRemoval(event) {
  event.preventDefault();
  const name = state.listTarget;
  const removing = $('list-delete').checked;
  const demo = state.demo !== null;
  let record;
  void submitChange('list', vault => {
    const { places, only } = listMembers(vault, name);
    if (!places.length) throw new Error(msg('Bu liste bu arada kaldırılmış.'));
    const gone = new Set(removing ? only.map(place => place.id) : []);
    const { vault: left, removed } = gone.size ? deletePlaces(vault, gone) : { vault, removed: [] };
    const kept = places.filter(place => !gone.has(place.id)).map(place => place.id);
    const keep = new Set(kept);
    record = { name, kept, removed, demo };
    return { ...left, places: left.places.map(place => keep.has(place.id) ? { ...place, lists: place.lists.filter(list => !sameLabel(list, name)) } : place) };
  }, () => {
    resetView();
    notice(record.removed.length ? msg`“${name}” listesi ve yalnız bu listede olan ${amount(record.removed.length)} yer silindi.` :
      msg`“${name}” listesi kaldırıldı; ${amount(record.kept.length)} yer arşivinde duruyor.`, [], false, { listRemoval: record });
  });
}

async function undoListRemoval() {
  const record = undoList;
  if (!record || record.demo !== (state.demo !== null) || busy()) return;
  state.writing = true;
  try {
    await updateVault(vault => {
      const back = record.removed.length ? restorePlaces(vault, record.removed) : vault;
      const kept = new Set(record.kept);
      return { ...back, places: back.places.map(place => kept.has(place.id) && !place.lists.some(list => sameLabel(list, record.name)) ?
        { ...place, lists: [...place.lists, record.name] } : place) };
    });
    notice(msg`“${record.name}” listesi geri getirildi.`);
    render();
  } catch (error) {
    notice(msg('Liste geri getirilemedi.'), [{ name: msg('Kayıt'), message: error.message }], true, { listRemoval: record });
  } finally {
    state.writing = false;
    $('notice').querySelector('button')?.focus();
  }
}

async function undoCategorizing() {
  const record = undoCategorize;
  if (!record || record.demo !== (state.demo !== null) || busy()) return;
  state.writing = true;
  try {
    await updateVault(vault => record.previous ? undoAiAnswers(vault, record) : undoCategoryPlan(vault, record));
    notice(msg('Kategorilere ayırma geri alındı.'));
    render();
  } catch (error) {
    notice(msg('Kategoriler geri alınamadı.'), [{ name: msg('Kayıt'), message: error.message }], true, { categorized: record });
  } finally {
    state.writing = false;
    $('notice').querySelector('button')?.focus();
  }
}

const duplicateConflicts = {
  identity: () => msg('Google kimlikleri tam uyuşmuyor; kayıtları elle kontrol et.'),
  category: group => msg`Kişisel kategoriler farklı (${group.categories.map(categoryText).join(', ')}). Önce kayıtlardan birini düzenle.`,
};

function duplicateSummary(place) {
  const parts = [];
  if (place.lists.length) parts.push(msg`Liste: ${place.lists.join(', ')}`);
  if (place.category) parts.push(msg`Kategori: ${categoryText(place.category)}`);
  if (place.visitStatus) parts.push(visitStatusLabels[place.visitStatus]);
  if (place.note) parts.push(msg('Not var'));
  if (ratingValue(place.rating) !== null) parts.push(msg`Puan ${place.rating}${place.reviewCount ? ` (${place.reviewCount})` : ''}`);
  if (place.address || place.city) parts.push(place.address || place.city);
  return parts.join(' · ') || msg('Ek ayrıntı yok');
}

function duplicateRow(group) {
  const row = node('li', 'suggestion-group');
  const heading = node(group.conflict ? 'div' : 'label', 'suggestion-choice');
  if (!group.conflict) {
    const checkbox = node('input');
    checkbox.type = 'checkbox';
    checkbox.checked = true;
    checkbox.dataset.duplicateGroup = group.key;
    heading.append(checkbox);
  }
  heading.append(node('strong', '', group.places[0].name), node('span', 'muted suggestion-count', msg`${amount(group.places.length)} kayıt`));
  row.append(heading);
  if (group.conflict) row.append(node('p', 'duplicate-conflict', duplicateConflicts[group.conflict](group)));
  const records = node('ul', 'duplicate-records');
  group.places.forEach((place, index) => {
    const item = node('li', '', place.name);
    if (!index && !group.conflict) item.append(node('span', 'duplicate-primary', msg('Kalacak kayıt')));
    item.append(node('small', 'muted', duplicateSummary(place)));
    records.append(item);
  });
  row.append(records);
  return row;
}

function openDuplicates() {
  if (state.importBusy || state.writing || $('duplicates-dialog').open) return;
  duplicateDraft = currentDuplicates();
  const mergeable = duplicateDraft.filter(group => !group.conflict).length;
  $('duplicates-caption').textContent = mergeable ?
    msg`Google Haritalar’da aynı yeri gösteren ${amount(mergeable)} kayıt grubu var. Birleştirince listeler, notlar, etiketler ve kişisel düzenlemeler tek kayıtta toplanır; fazla kayıtlar kaldırılır.` :
    msg('Kendiliğinden birleştirilebilecek kopya yok. Aşağıdaki kayıtları elle kontrol et.');
  $('duplicates-error').hidden = true;
  $('duplicates-save').hidden = !mergeable;
  $('duplicates-save').disabled = false;
  $('duplicates-close').textContent = mergeable ? msg('Vazgeç') : msg('Kapat');
  $('duplicates-list').replaceChildren(...duplicateDraft.map(duplicateRow));
  $('duplicates-dialog').showModal();
  $('duplicates-title').focus();
}

function saveDuplicates() {
  if (!duplicateDraft) return;
  const selected = new Set([...$('duplicates-list').querySelectorAll('[data-duplicate-group]:checked')].map(input => input.dataset.duplicateGroup));
  if (!selected.size) return;
  const demo = state.demo !== null;
  let result;
  void submitChange('duplicates', vault => {
    result = mergeDuplicates(vault, selected);
    return result.vault;
  }, () => {
    const places = new Map(visibleVault().places.map(place => [place.id, place]));
    const groups = result.groups.map(({ id, before }) => ({ before, merged: places.get(id) }));
    const removed = groups.reduce((total, group) => total + group.before.length - 1, 0);
    for (const group of groups) for (const place of group.before.slice(1)) state.selected.delete(place.id);
    const skipped = selected.size - groups.length;
    if (!groups.length) notice(msg('Seçilen kayıtlar bu arada değiştiği için birleştirme yapılmadı.'), [], true);
    else notice(msg`${amount(groups.length)} kopya grubu birleştirildi, ${amount(removed)} fazla kayıt kaldırıldı.${skipped ? msg` Değişen ${amount(skipped)} grup atlandı.` : ''}`,
      [], false, { merged: { groups, demo } });
  });
}

async function undoDuplicateMerge() {
  const record = undoMerge;
  if (!record || record.demo !== (state.demo !== null) || state.writing || state.importBusy) return;
  state.writing = true;
  let restored = 0;
  try {
    await updateVault(vault => {
      const result = restoreDuplicates(vault, record.groups);
      restored = result.restored;
      return result.vault;
    });
    const kept = record.groups.length - restored;
    notice(kept ? msg`${amount(restored)} grup ayrıldı. Sonradan değişen ${amount(kept)} kayıt olduğu gibi bırakıldı.` : msg('Birleştirme geri alındı.'), [], Boolean(kept));
    render();
  } catch (error) {
    notice(msg('Birleştirme geri alınamadı.'), [{ name: msg('Kayıt'), message: error.message }], true, { merged: record });
  } finally {
    state.writing = false;
    $('notice').querySelector('button')?.focus();
  }
}

async function markCategorySeen() {
  if (state.writing || state.importBusy || !['category', 'auto'].includes(state.view.type)) return;
  const category = state.view.type === 'category' ? state.view.name : null;
  const ids = new Set(viewPlaces(visibleVault().places).filter(place => place.categoryNew).map(place => place.id));
  if (!ids.size) return;
  state.writing = true;
  try {
    await updateVault(vault => ({
      places: vault.places.map(place => {
        if (!ids.has(place.id) || !place.categoryNew || (category !== null && !sameLabel(place.category, category))) return place;
        const updated = { ...place };
        delete updated.categoryNew;
        return updated;
      }),
    }));
    render();
    $('view-title').focus();
  } catch (error) {
    notice(error.message || msg('Görüldü bilgisi kaydedilemedi.'), [], true);
  } finally {
    state.writing = false;
  }
}

// A field for a category name with the archive's categories listed under it. Typing narrows the list; when the name
// is new, the first row creates it. Arrow keys move through the rows, Enter picks one and Escape closes the list.
// `clear` adds a row that leaves the places without a category.
const combos = new Map();

function comboOptions(input) {
  const { clear } = combos.get(input.id);
  const vault = visibleVault();
  const typed = input.value.trim();
  const counts = namedCounts(vault.places.map(place => place.category));
  const names = [...vault.categories].sort(compareCategory).filter(name => !typed || fold(categoryText(name)).includes(fold(typed)));
  const options = names.map(name => ({ kind: 'existing', name: categoryText(name), count: counts.get(fold(name))?.count || 0 }));
  if (typed && !vault.categories.some(name => sameLabel(name, categoryValue(typed)))) options.unshift({ kind: 'new', name: typed });
  if (clear) options.push({ kind: 'clear', name: '' });
  return options;
}

function drawCombo(input, active = 0) {
  const combo = combos.get(input.id);
  const { list } = combo;
  combo.options = comboOptions(input);
  combo.active = Math.max(0, Math.min(active, combo.options.length - 1));
  list.replaceChildren(...combo.options.map((option, index) => {
    const row = node('li', `combo-option${option.kind === 'existing' ? '' : ` combo-${option.kind}`}`);
    row.id = `${list.id}-${index}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(index === combo.active));
    row.dataset.index = String(index);
    if (option.kind === 'new') row.append(icon('plus'), msg`“${option.name}” kategorisini oluştur`);
    else if (option.kind === 'clear') row.append(icon('close'), msg('Kategorisiz bırak'));
    else row.append(categoryMark(categoryValue(option.name)), node('span', 'multi-name', option.name), node('span', 'combo-count', msg`${amount(option.count)} yer`));
    return row;
  }));
  if (!combo.options.length) list.append(node('li', 'combo-empty', msg('Henüz kategori yok. Bir ad yazarak oluştur.')));
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (combo.options.length) input.setAttribute('aria-activedescendant', `${list.id}-${combo.active}`);
  else input.removeAttribute('aria-activedescendant');
}

function closeCombo(input) {
  combos.get(input.id).list.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function pickCombo(input, index) {
  const combo = combos.get(input.id);
  input.value = combo.options[index].name;
  combo.cleared = combo.options[index].kind === 'clear';
  closeCombo(input);
  // Others listening to the field learn about the pick, but the list stays closed.
  combo.picking = true;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  combo.picking = false;
}

function setupCombo(input, list, { clear = false } = {}) {
  const combo = { list, clear, options: [], active: 0, picking: false, cleared: false };
  combos.set(input.id, combo);
  // The category dialog's field is a list only while it picks a category for places.
  const listed = () => input.getAttribute('role') === 'combobox';
  input.addEventListener('focus', () => { if (listed()) drawCombo(input); });
  input.addEventListener('click', () => { if (listed() && list.hidden) drawCombo(input); });
  input.addEventListener('input', () => {
    if (combo.picking) return;
    combo.cleared = false;
    if (listed()) drawCombo(input);
  });
  input.addEventListener('blur', () => { if (listed()) closeCombo(input); });
  input.addEventListener('keydown', event => {
    if (!listed()) return;
    const open = !list.hidden;
    const count = combo.options.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      drawCombo(input, open && count ? (combo.active + step + count) % count : 0);
    } else if (event.key === 'Enter' && open && count) {
      event.preventDefault();
      pickCombo(input, combo.active);
    } else if (event.key === 'Escape' && open) {
      // Escape closes the list first; a second Escape closes the dialog.
      event.preventDefault();
      event.stopPropagation();
      closeCombo(input);
    }
  });
  // The list keeps the field focused, so a click picks a row without closing the list first.
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-index]');
    if (row) pickCombo(input, Number(row.dataset.index));
  });
}

// The icon choices: Otomatik shows what the archive would pick for the name typed so far.
function iconChoice(value, label = value) {
  const option = node('label', 'emoji-option');
  const input = node('input');
  input.type = 'radio';
  input.name = 'category-icon';
  input.value = value;
  input.setAttribute('aria-label', label);
  option.append(input, node('span', '', value));
  return option;
}

function drawCategoryIcons(chosen) {
  const auto = iconChoice('', msg('Otomatik'));
  auto.classList.add('emoji-auto');
  auto.title = msg('Simgeyi kategori adından seç');
  auto.querySelector('span').id = 'category-auto-icon';
  // An icon set elsewhere, outside the usual choices, stays selectable.
  const custom = chosen && !categoryIconChoices.includes(chosen) ? [iconChoice(chosen)] : [];
  $('category-emojis').replaceChildren(auto, ...custom, ...categoryIconChoices.map(value => iconChoice(value)));
  for (const input of $('category-emojis').querySelectorAll('input')) input.checked = input.value === chosen;
}

const chosenCategoryIcon = () => $('category-emojis').querySelector('input:checked')?.value || '';
const ownEmojiHint = msg('Emoji listesini Windows’ta Windows + nokta (.), Mac’te Control + Command + Boşluk açar.');

// Any emoji typed or pasted, as from the system's emoji list, becomes a tile of its own and is chosen.
function chooseOwnEmoji() {
  const field = $('category-own-emoji');
  const icon = categoryIconValue(field.value);
  const wrong = Boolean(field.value.trim()) && !icon;
  $('category-own-emoji-hint').textContent = wrong ? msg('Buraya yalnız bir emoji yaz.') : ownEmojiHint;
  $('category-own-emoji-hint').classList.toggle('is-error', wrong);
  field.toggleAttribute('aria-invalid', wrong);
  if (!icon) return;
  drawCategoryIcons(icon);
  updateCategoryForm();
}

// Keeps the dialog in step with the name typed: the icon choice appears for a new category, and the button says
// what pressing it will do.
function updateCategoryForm() {
  const mode = state.categoryMode;
  const name = categoryValue($('category-name').value.trim());
  const existing = visibleVault().categories.find(category => sameLabel(category, name));
  const picking = mode === 'bulk' || mode === 'row';
  $('category-emoji-field').hidden = picking && (!name || Boolean(existing));
  $('category-auto-icon').replaceChildren(name ? categoryMark(name) : emojiMark('📍'), ' ' + msg('Otomatik'));
  $('category-error').hidden = true;
  if (!picking) return;
  // An empty field asks for a choice; removing the category takes picking Kategorisiz bırak.
  const cleared = combos.get('category-name').cleared;
  $('category-save').textContent = !name ? (cleared ? msg('Kategoriyi kaldır') : msg('Kategori ata')) : existing ? msg('Kategori ata') : msg('Oluştur ve ata');
  $('category-save').disabled = !name && !cleared;
}

function showCategory(mode, id = '') {
  const form = $('category-form');
  const label = $('category-name');
  const place = mode === 'row' ? visibleVault().places.find(item => item.id === id) : null;
  if (mode === 'row' && !place) return;
  state.categoryMode = mode;
  // The window keeps what it was opened for, so a change of page behind it cannot redirect the save.
  state.categoryTarget = mode === 'edit' ? state.view.name : id;
  const picking = mode === 'bulk' || mode === 'row';
  $('category-title').textContent = mode === 'edit' ? msg('Kategoriyi düzenle') : mode === 'bulk' ? msg`${amount(state.selected.size)} yere kategori ata` :
    mode === 'row' ? place.name : msg('Kategori ekle');
  label.value = categoryText(mode === 'edit' ? state.categoryTarget : place?.category || '');
  label.defaultValue = label.value;
  label.required = !picking;
  label.placeholder = picking ? msg('Ara veya yeni bir ad yaz') : msg('Örneğin Kahvaltı yerleri');
  $('category-name-label').textContent = picking ? msg('Kategori') : msg('Kategori adı');
  // Only choosing a category for places needs the list; naming a new one is a plain field.
  if (picking) {
    label.setAttribute('role', 'combobox');
    label.setAttribute('aria-controls', 'category-list');
    label.setAttribute('aria-autocomplete', 'list');
    label.setAttribute('aria-expanded', 'false');
  } else {
    for (const attribute of ['role', 'aria-controls', 'aria-autocomplete', 'aria-expanded', 'aria-activedescendant']) label.removeAttribute(attribute);
    $('category-list').hidden = true;
  }
  form.querySelector('.combo-chevron').hidden = !picking;
  $('bulk-hint').hidden = !picking;
  $('delete-category').hidden = mode !== 'edit';
  $('category-error').hidden = true;
  $('category-save').textContent = mode === 'add' ? msg('Kategori ekle') : msg('Kaydet');
  state.categoryIconInitial = mode === 'edit' ? visibleVault().categoryIcons?.[fold(state.categoryTarget)] || '' : '';
  combos.get('category-name').cleared = false;
  $('category-save').disabled = false;
  $('bulk-hint').textContent = mode === 'bulk' ? msg('Seçtiğin kategori bu yerlerin şu anki kategorisinin yerine geçer.') :
    msg('Seçtiğin kategori bu yerin şu anki kategorisinin yerine geçer.');
  drawCategoryIcons(state.categoryIconInitial);
  $('category-own-emoji').value = '';
  chooseOwnEmoji();
  updateCategoryForm();
  $('category-dialog').showModal();
  label.focus();
}

function saveCategory(event) {
  event.preventDefault();
  const label = categoryValue(formValue(event.currentTarget, 'category').value.trim());
  const mode = state.categoryMode;
  const old = state.categoryTarget;
  const targets = mode === 'row' ? new Set([state.categoryTarget]) : new Set(state.selected);
  const chosenIcon = categoryIconValue(chosenCategoryIcon());
  void submitChange('category', vault => {
    const existing = vault.categories.find(name => sameLabel(name, label));
    if (!label && !['bulk', 'row'].includes(mode)) throw new Error(msg('Bir kategori adı yaz.'));
    const icons = { ...vault.categoryIcons };
    if (mode === 'bulk' || mode === 'row') {
      const category = existing || label;
      if (category && !existing && chosenIcon) icons[fold(category)] = chosenIcon;
      return {
        places: vault.places.map(place => targets.has(place.id) ? setManualCategory(place, category) : place),
        categories: uniqueLabels([...vault.categories, category]),
        categoryIcons: icons,
      };
    }
    if (existing && !(mode === 'edit' && sameLabel(old, existing))) throw new Error(msg('Bu kategori zaten var.'));
    if (mode === 'edit') {
      if (!vault.categories.some(name => sameLabel(name, old))) throw new Error(msg('Bu kategori başka bir sekmede değiştirildi.'));
      // The icon goes with the name, or changes to the one picked.
      delete icons[fold(old)];
      if (chosenIcon) icons[fold(label)] = chosenIcon;
      return {
        places: vault.places.map(place => sameLabel(place.category, old) ? { ...place, category: label } : place),
        categories: vault.categories.map(name => sameLabel(name, old) ? label : name),
        categoryIcons: icons,
      };
    }
    if (chosenIcon) icons[fold(label)] = chosenIcon;
    return { ...vault, categories: [...vault.categories, label], categoryIcons: icons };
  }, () => {
    if (mode === 'bulk') {
      state.selected.clear();
      notice(label ? msg`Seçili yerler ${categoryText(label)} kategorisine eklendi.` : msg('Seçili yerlerin kategorisi kaldırıldı.'));
    } else if (mode === 'row') notice(label ? msg`Yer ${categoryText(label)} kategorisine eklendi.` : msg('Yerin kategorisi kaldırıldı.'));
    else {
      state.selected.clear();
      state.view = { type: 'category', name: label };
      resetFilters();
      notice(mode === 'edit' ? msg('Kategori güncellendi.') : msg('Kategori eklendi.'));
    }
  });
}

async function deleteCategory() {
  const label = state.categoryTarget;
  if (!await ask(msg('Kategori silinsin mi?'), msg`${categoryText(label)} kategorisi silinir. Bu kategorideki yerler arşivinde kalır.`, msg('Kategoriyi sil'))) return;
  void submitChange('category', vault => ({
    // Deleting a category is not a verdict on its places: they stay open to new proposals.
    places: vault.places.map(place => sameLabel(place.category, label) ? clearCategory(place) : place),
    categories: vault.categories.filter(name => !sameLabel(name, label)),
  }), () => {
    resetView();
    notice(msg('Kategori silindi.'));
  });
}

function changePage(offset) {
  state.page += offset;
  renderResults();
  $('rows-area').scrollIntoView({ block: 'start' });
}

let confirmation = null;

// Asks in the page's own dialog, which keeps the archive's look and can be styled and tested.
function ask(title, message, accept) {
  const dialog = $('confirm-dialog');
  if (dialog.open) return Promise.resolve(false);
  $('confirm-title').textContent = title;
  $('confirm-message').textContent = message;
  $('confirm-accept').textContent = accept;
  return new Promise(resolve => {
    confirmation = { resolve, accepted: false };
    dialog.showModal();
  });
}

// Closes at once when nothing would be lost, so callers can carry on in the same step.
// A dialog opened from another one shows the way back to it above its title.
function offerReturn(dialog, label, reopen) {
  dialogReturns.set(dialog.id, reopen);
  const button = dialog.querySelector('[data-action="dialog-return"]');
  button.querySelector('.dialog-return-label').textContent = label;
  button.hidden = false;
}

function showAiReturn(label) {
  $('suggestions-ai-back-label').textContent = label;
  $('suggestions-ai-back').hidden = false;
}

function closeDialog(dialog, then = () => {}) {
  if (state.writing) return;
  if (dialog.id === 'import-dialog' && state.importBusy) {
    cancelImport();
    return;
  }
  let placeChanged = false;
  if (dialog.id === 'place-dialog' && state.editing) {
    const initial = editablePlace(state.editing);
    placeChanged = !sameValue(placeFormFields($('place-form'), initial), initial);
  }
  const category = formValue($('category-form'), 'category');
  const categoryChanged = dialog.id === 'category-dialog' &&
    (category.value.trim() !== category.defaultValue || chosenCategoryIcon() !== state.categoryIconInitial);
  const finish = () => {
    dialog.close();
    then();
  };
  if (!placeChanged && !categoryChanged) return finish();
  void ask(msg('Değişiklikler kaydedilmedi'), msg('Pencereyi kapatırsan yaptığın değişiklikler kaybolur.'), msg('Değişiklikleri at'))
    .then(discard => { if (discard) finish(); });
}

function handleClick(event) {
  // A click anywhere else closes an open filter list, as a select menu would.
  for (const [field, { id }] of Object.entries(multiFilters)) {
    if (!$(`${id}-panel`).hidden && !event.target.closest(`#${id}-field`)) toggleMulti(field, false);
  }
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action } = button.dataset;
  // Each fix opens its own screen, so the health overview steps aside first and the new screen offers the way back.
  const fromHealth = action !== 'close' && Boolean(button.closest('#health-dialog'));
  if (fromHealth) $('health-dialog').close();
  switch (action) {
    case 'home': changeView('all', ''); break;
    case 'view': changeView(button.dataset.view, button.dataset.name); break;
    case 'import': openImport(); break;
    case 'open-history': openHistory(); break;
    case 'open-backup': openBackup(); break;
    case 'open-health': openHealth(); break;
    case 'health-filter': showHealthFilter(button.dataset.filter); break;
    case 'complete-details': openImport(); break;
    case 'backup-now': void backupNow(); break;
    case 'restore-pick': $('restore-input').click(); break;
    case 'restore-cancel': restoreDraft = null; $('restore-confirm').hidden = true; break;
    case 'restore-apply': applyRestore(); break;
    case 'review-unseen': reviewUnseen(button.dataset.id); break;
    case 'history-more': {
      historyLimit += pageSize;
      renderHistory();
      $('history-list').querySelectorAll('summary')[historyLimit - pageSize]?.focus();
      break;
    }
    case 'pick-files': $('file-input').click(); break;
    case 'pick-takeout': $('takeout-input').click(); break;
    case 'cancel-import': cancelImport(); break;
    case 'apply-takeout': void applyTakeout(); break;
    case 'help': showGuide(location.protocol === 'chrome-extension:' ? 'maps' : 'takeout'); break;
    case 'takeout-help': showGuide('takeout'); break;
    case 'dialog-return': {
      const dialog = button.closest('dialog');
      closeDialog(dialog, dialogReturns.get(dialog.id));
      break;
    }
    case 'close': closeDialog(button.closest('dialog')); break;
    case 'confirm-accept':
      confirmation.accepted = true;
      $('confirm-dialog').close();
      break;
    case 'dismiss': undoDeletion = null; undoMerge = null; undoCategorize = null; undoList = null; categorizeScope = null; $('notice').hidden = true; break;
    case 'demo': showDemo(); break;
    case 'discover-demo':
      discovery.area = null;
      discovery.demoHistory = [];
      showDemo();
      changeView('discover', '');
      break;
    case 'exit-demo': state.demo = null; $('notice').hidden = true; resetView(); render(); break;
    case 'discover-next': renderDiscovery(visibleVault(), true); break;
    case 'open-plan': {
      const { id, second } = button.dataset;
      openPlan(second ? [id, second] : [id]);
      break;
    }
    case 'place-plan': {
      const id = state.editing?.id;
      if (id) closeDialog($('place-dialog'), () => {
        if (openPlan([id])) offerReturn($('plan-dialog'), msg('Yeri düzenle'), () => editPlace(id));
      });
      break;
    }
    case 'export': openExport(); break;
    case 'export-csv': case 'export-json': case 'export-geo': case 'export-gpx': case 'export-kml': case 'export-print': runExport(action); break;
    case 'edit-place': editPlace(button.dataset.id); break;
    case 'show-list': case 'show-map':
      state.mapMode = action === 'show-map';
      renderColumns();
      renderResults();
      break;
    case 'allow-map':
      mapState.consent = true;
      mapState.failed = false;
      try { localStorage.setItem(mapConsentKey, '1'); } catch { /* The agreement then lasts until the page closes. */ }
      renderMap();
      break;
    case 'forget-map':
      // The map closes and the agreement card takes its place until the person agrees again.
      mapState.consent = false;
      try { localStorage.removeItem(mapConsentKey); } catch { /* Nothing was kept in this browser. */ }
      mapState.view.remove();
      mapState.view = null;
      renderMap();
      document.querySelector('#map-consent [data-action="allow-map"]').focus();
      break;
    case 'place-nearby': showNearby(); break;
    case 'add-place': {
      if (state.importBusy || state.writing) break;
      $('import-dialog').close();
      editPlace();
      offerReturn($('place-dialog'), msg('Yer ekle'), openImport);
      break;
    }
    case 'delete-place': void removePlaces(new Set([state.editing.id]), true); break;
    case 'delete-row': void removePlaces(new Set([button.dataset.id])); break;
    case 'bulk-delete': void removePlaces(new Set(state.selected)); break;
    case 'bulk-uncategorize': removeFromCategory(); break;
    case 'restore-forgotten': void restoreForgotten(button.dataset.id); break;
    case 'undo-delete': void undoDelete(); break;
    case 'undo-merge': void undoDuplicateMerge(); break;
    case 'find-duplicates': openDuplicates(); break;
    case 'merge-duplicates': saveDuplicates(); break;
    case 'add-category': showCategory('add'); break;
    case 'suggest-categories': {
      const fromAi = $('ai-dialog').open;
      if (fromAi) $('ai-dialog').close();
      openSuggestions();
      if (fromAi) showAiReturn(msg('Yapay zekayla ayır'));
      break;
    }
    case 'ai-categorize': openAi(); break;
    case 'copy-ai-prompt': void copyAiPrompt(Number(button.dataset.part)); break;
    case 'read-ai-answer': readAi(); break;
    case 'back-to-ai': closeDialog(button.closest('dialog'), () => openAi(true)); break;
    case 'preview-categories': openSuggestions(categorizeScope); break;
    case 'undo-categorize': void undoCategorizing(); break;
    case 'apply-suggestions': saveSuggestions(); break;
    case 'mark-category-seen': void markCategorySeen(); break;
    case 'edit-category': showCategory('edit'); break;
    case 'remove-list': openListRemoval(); break;
    case 'undo-list': void undoListRemoval(); break;
    case 'delete-category': void deleteCategory(); break;
    case 'bulk-category': showCategory('bulk'); break;
    case 'row-category': showCategory('row', button.dataset.id); break;
    case 'unselect': state.selected.clear(); renderSelection(); break;
    case 'toggle-categories':
      categoriesExpanded = !categoriesExpanded;
      renderNavigation(visibleVault());
      $('category-toggle').scrollIntoView({ block: 'nearest' });
      break;
    case 'toggle-lists': {
      listsCollapsed = !listsCollapsed;
      try { localStorage.setItem(listsCollapsedKey, listsCollapsed ? '1' : ''); } catch { /* The choice then lasts until the page closes. */ }
      renderNavigation(visibleVault());
      break;
    }
    case 'toggle-multi': toggleMulti(button.dataset.filter); break;
    case 'toggle-columns': toggleColumns(); break;
    case 'show-columns': setColumns([]); break;
    case 'clear-multi': {
      const { filter } = button.dataset;
      state[filter] = [];
      drawMultiOptions(filter);
      multiChanged(filter);
      break;
    }
    case 'toggle-filters': setFiltersOpen(!filtersOpen); break;
    case 'clear': resetFilters(); renderResults(); $('search').focus(); break;
    case 'clear-filters': clearFilterValues(); render(); $('filter-toggle').focus(); break;
    case 'search-area':
      state.area = mapState.moved;
      mapState.moved = null;
      state.page = 0;
      renderResults();
      break;
    case 'clear-area':
      state.area = null;
      state.page = 0;
      renderResults();
      break;
    case 'prev': changePage(-1); break;
    case 'next': changePage(1); break;
    case 'back-to-health': closeDialog(button.closest('dialog'), openHealth); break;
  }
  if (fromHealth) for (const back of document.querySelectorAll('dialog[open] .dialog-back')) back.hidden = false;
}

// A section opened by hand inside a dialog is scrolled into view, its heading kept in sight, so what it shows is not
// left below the footer. Sections the page opens itself are left where they are.
function revealSection(event) {
  const details = event.target;
  if (details !== openedSection) return;
  openedSection = null;
  const area = details.open && details.closest('.dialog-body');
  if (!area) return;
  const box = details.getBoundingClientRect();
  const view = area.getBoundingClientRect();
  const below = box.bottom - view.bottom;
  if (below > 0) area.scrollTop += Math.min(below + 12, box.top - view.top - 8);
}

function attachEvents() {
  document.addEventListener('click', handleClick);
  document.addEventListener('click', event => { openedSection = event.target.closest('dialog summary')?.parentElement ?? null; }, true);
  document.addEventListener('toggle', revealSection, true);
  // A dialog opened again starts at its top, not where it was last left.
  document.addEventListener('close', event => {
    for (const area of event.target.querySelectorAll('.dialog-body')) area.scrollTop = 0;
  }, true);
  $('missing-field-options').replaceChildren(...Object.entries(placeGapFields).map(([key, { label }]) => new Option(msg`${label} eksik`, key)));
  window.addEventListener('afterprint', () => $('print-sheet').replaceChildren());
  const navigation = $('navigation');
  navigation.addEventListener('scroll', updateNavFade, { passive: true });
  new ResizeObserver(updateNavFade).observe(navigation);
  window.addEventListener('hashchange', showHistoryFromLink);
  window.addEventListener('popstate', () => {
    if (ownsHash()) return;
    applyRoute();
    render();
    // Back and Forward leave the page the open window belongs to, so they close it as its × would:
    // unsaved changes are asked about first, and a question already on screen stays to be answered.
    const open = document.querySelector('dialog[open]');
    if (open && !$('confirm-dialog').open) closeDialog(open);
  });
  $('history-dialog').addEventListener('close', () => {
    if (location.hash === historyHash) {
      const url = new URL(location.href);
      url.hash = currentRoute();
      history.replaceState(history.state, '', url.href);
    }
    if (document.activeElement === document.body) $('history-button').focus();
  });
  $('place-form').addEventListener('submit', savePlace);
  $('plan-form').addEventListener('submit', downloadPlan);
  $('plan-time').addEventListener('input', () => {
    $('plan-time').removeAttribute('aria-invalid');
    $('plan-status').hidden = true;
  });
  $('plan-dialog').addEventListener('close', () => {
    planDraft = null;
    $('plan-qr').removeAttribute('src');
  });
  $('discover-area').addEventListener('change', () => {
    discovery.area = $('discover-area').value;
    renderDiscovery(visibleVault());
    syncLocation();
  });
  $('discover-interest').addEventListener('change', () => {
    discovery.interest = $('discover-interest').value;
    renderDiscovery(visibleVault());
    syncLocation();
  });
  $('place-form').addEventListener('input', event => {
    event.target.removeAttribute('aria-invalid');
    if (['name', 'personalTags'].includes(event.target.name)) renderTagSuggestions();
  });
  formValue($('place-form'), 'rating').addEventListener('paste', pasteRatingLine);
  $('category-form').addEventListener('submit', saveCategory);
  $('list-form').addEventListener('submit', saveListRemoval);
  $('list-form').addEventListener('change', updateListRemoval);
  $('category-name').addEventListener('input', updateCategoryForm);
  $('category-own-emoji').addEventListener('input', chooseOwnEmoji);
  setupCombo($('category-name'), $('category-list'), { clear: true });
  setupCombo($('place-category'), $('place-category-list'));
  $('ai-answer').addEventListener('input', describeAiAnswer);
  $('suggestions-dialog').addEventListener('close', () => { suggestionDraft = null; });
  $('duplicates-dialog').addEventListener('close', () => { duplicateDraft = null; });
  $('duplicates-list').addEventListener('change', () => {
    $('duplicates-save').disabled = state.writing || !$('duplicates-list').querySelector('input:checked');
  });
  $('suggestions-dialog').addEventListener('input', updateSuggestionTotal);
  $('show-new-only').addEventListener('change', event => {
    state.newOnly = event.target.checked;
    state.page = 0;
    state.selected.clear();
    renderResults();
  });
  $('export-scope').addEventListener('change', refreshExports);
  $('nearby-radius').addEventListener('change', event => {
    if (state.view.type !== 'nearby') return;
    state.view.radius = Number(event.target.value);
    state.page = 0;
    render();
  });
  $('export-dialog').addEventListener('close', () => { exportDraft = null; });
  $('place-dialog').addEventListener('close', () => {
    state.editing = null;
    finishQuickAdd();
  });
  for (const id of ['file-input', 'takeout-input']) {
    $(id).addEventListener('change', event => {
      const files = Array.from(event.target.files);
      event.target.value = '';
      void importFiles(files, { takeout: id === 'takeout-input' });
    });
  }
  $('takeout-dialog').addEventListener('close', () => { takeoutDraft = null; });
  $('restore-input').addEventListener('change', event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) void prepareRestore(file);
  });
  $('restore-confirm').addEventListener('change', drawRestoreChoice);
  $('auto-backup').addEventListener('change', event => void toggleAutoBackup(event));
  $('backup-dialog').addEventListener('close', () => { restoreDraft = null; });
  $('confirm-dialog').addEventListener('close', () => confirmation.resolve(confirmation.accepted));
  $('takeout-reviews').addEventListener('change', () => { if (!state.writing) rebuildTakeout(); });
  $('takeout-candidates').addEventListener('change', event => {
    const id = event.target.dataset.takeoutChoice;
    if (!id || state.writing) return;
    takeoutDraft.decisions.set(id, event.target.value);
    rebuildTakeout(id);
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      const back = dialog.querySelector('.dialog-back');
      if (back) back.hidden = true;
      const ret = dialog.querySelector('[data-action="dialog-return"]');
      if (ret) ret.hidden = true;
      dialogReturns.delete(dialog.id);
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      closeDialog(dialog);
    });
  }
  // "/" jumps to search, as on many sites, unless the person is typing or a dialog is open.
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if ($('search').closest('[hidden]')) return;
    event.preventDefault();
    $('search').focus();
  });
  $('search').addEventListener('input', event => {
    state.query = fold(event.target.value);
    state.page = 0;
    state.selected.clear();
    renderResults();
  });
  for (const [field, id] of Object.entries(filterInputs)) {
    const input = $(id);
    input.addEventListener(input.type === 'number' ? 'input' : 'change', () => {
      const valid = input.validity.valid;
      if (field === 'minimumReviews') showReviewValidation(!valid);
      if (!valid) return;
      state[field] = input.value;
      state.page = 0;
      state.selected.clear();
      renderResults();
    });
  }
  for (const [field, { id }] of Object.entries(multiFilters)) {
    $(`${id}-search`).addEventListener('input', () => drawMultiOptions(field));
    // Tabbing out of the list closes it, as a select menu would. A click on the list itself moves focus nowhere and keeps it open.
    $(`${id}-field`).addEventListener('focusout', ({ relatedTarget }) => {
      if (!$(`${id}-panel`).hidden && relatedTarget && !$(`${id}-field`).contains(relatedTarget)) toggleMulti(field, false);
    });
    $(`${id}-field`).addEventListener('keydown', event => {
      if (event.key !== 'Escape' || $(`${id}-panel`).hidden) return;
      event.preventDefault();
      toggleMulti(field, false);
      $(`${id}-toggle`).focus();
    });
    $(`${id}-options`).addEventListener('change', ({ target }) => {
      state[field] = target.checked ? [...state[field], target.value] : state[field].filter(value => value !== target.value);
      drawMultiSummary(field);
      multiChanged(field);
    });
  }
  // A shadow beside the names says there are columns scrolled out of view under them.
  document.querySelector('.table-scroll').addEventListener('scroll', ({ currentTarget }) => {
    currentTarget.classList.toggle('is-scrolled', currentTarget.scrollLeft > 0);
  }, { passive: true });
  $('ai-dialog').querySelector('.ai-scope').addEventListener('change', ({ target }) => {
    aiState.scope = target.value;
    renderAiParts();
  });
  $('columns-options').addEventListener('change', ({ target }) => {
    setColumns(placeColumns.map(({ key }) => key).filter(key => key === target.value ? !target.checked : hiddenColumns.has(key)));
    $('columns-options').querySelector(`input[value="${target.value}"]`).focus();
  });
  $('columns-field').addEventListener('focusout', ({ relatedTarget }) => {
    if (!$('columns-panel').hidden && relatedTarget && !$('columns-field').contains(relatedTarget)) toggleColumns(false);
  });
  $('columns-field').addEventListener('keydown', event => {
    if (event.key !== 'Escape' || $('columns-panel').hidden) return;
    event.preventDefault();
    toggleColumns(false);
    $('columns-toggle').focus();
  });
  $('reviewed-only').addEventListener('change', event => {
    state.reviewedOnly = event.target.checked;
    state.page = 0;
    state.selected.clear();
    renderResults();
  });
  $('sort').addEventListener('change', event => {
    state.sort = event.target.value;
    state.page = 0;
    renderResults();
  });
  $('select-all').addEventListener('change', event => {
    state.selected = new Set(event.target.checked ? state.results.map(place => place.id) : []);
    renderSelection();
  });
  $('places-body').addEventListener('change', event => {
    const { selectPlace } = event.target.dataset;
    if (!selectPlace) return;
    if (event.target.checked) state.selected.add(selectPlace);
    else state.selected.delete(selectPlace);
    renderSelection();
  });
  for (const id of ['welcome-drop', 'dialog-drop']) {
    const area = $(id);
    area.addEventListener('dragover', event => {
      if (event.dataTransfer.types.includes('Files')) area.classList.add('drop-active');
    });
    area.addEventListener('dragleave', event => {
      if (!area.contains(event.relatedTarget)) area.classList.remove('drop-active');
    });
  }
  window.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  window.addEventListener('drop', event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    for (const area of document.querySelectorAll('.drop-active')) area.classList.remove('drop-active');
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (!dialog || dialog.id === 'import-dialog') void importFiles(Array.from(event.dataTransfer.files));
  });
}

async function start() {
  storage = await openVault();
  state.vault = storage.vault;
  // A browser short of disk space may clear a page's saved data. Asking to keep it stops that where the browser
  // agrees; the extension also holds the unlimitedStorage permission, which keeps Chrome from clearing it.
  void globalThis.navigator?.storage?.persist?.().catch(() => {});
  try { listsCollapsed = localStorage.getItem(listsCollapsedKey) === '1'; } catch { /* Folding then starts open. */ }
  try { setFiltersOpen(localStorage.getItem(filtersOpenKey) === '1', false); } catch { /* The filter panel then starts closed. */ }
  try {
    const saved = JSON.parse(localStorage.getItem(discoveryHistoryKey) || '[]');
    if (Array.isArray(saved)) discovery.history = saved.filter(id => typeof id === 'string').slice(-200);
  } catch { /* Suggestions will use the archive alone. */ }
  try {
    const saved = JSON.parse(localStorage.getItem(hiddenColumnsKey) || '[]');
    hiddenColumns = new Set(placeColumns.map(({ key }) => key).filter(key => Array.isArray(saved) && saved.includes(key)));
  } catch { /* Every column then starts shown. */ }
  try {
    mapState.consent = localStorage.getItem(mapConsentKey) === '1';
    $('map-consent-memory').textContent = msg('Bu onay bu tarayıcıda hatırlanır. Haritanın altındaki düğmeyle geri alabilirsin.');
  } catch {
    $('map-consent-memory').textContent = msg('Bu onay sayfa açık kaldığı sürece geçerli.');
  }
  $('map-consent-cdn').hidden = location.protocol === 'chrome-extension:';
  if (location.protocol === 'chrome-extension:') {
    $('welcome-copy').textContent = msg('Google Haritalar’da Kaydedilenler’den bir liste aç. PlacesVault simgesine tıkla ve Listeyi aktar’ı seç.');
    $('open-maps').hidden = false;
    $('import-from-maps').hidden = false;
    $('maps-guide').hidden = false;
    $('welcome-picker').classList.replace('primary', 'secondary');
  }
  try { changes = new BroadcastChannel(vaultChanges); } catch { /* Some local-file contexts isolate browser messaging. */ }
  if (changes) {
    changes.addEventListener('message', async event => {
      if (!['archive-updated', 'maps-capture'].includes(event.data)) return;
      const version = ++readVersion;
      try {
        const vault = await storage.read();
        if (version !== readVersion) return;
        state.vault = vault;
        if (state.demo && event.data === 'maps-capture' && !document.querySelector('dialog[open]')) {
          state.demo = null;
          resetView();
        }
        if (!state.demo) render();
        if ($('history-dialog').open) renderHistory();
      } catch {
        notice(msg('Güncel arşivi okumak için sayfayı yenile.'), [], true);
      }
    });
  }
  attachEvents();
  // A popup can change the language while this tab is open. Protect drafts, selections and undo.
  followLanguage(window, () => storage.persistent && !busy() && !state.demo && !state.selected.size &&
    $('notice').hidden && !document.querySelector('dialog[open]'));
  applyRoute();
  render();
  showHistoryFromLink();
  void openQuickAddFromLink();
  if (!storage.persistent) notice(msg('Tarayıcı kalıcı kayıt açamadı. Oturumu kapatmadan önce JSON yedeği indir.'), [], true);
  else void runAutoBackup(true);
}

mountLanguage(document, () => {
  if (busy()) return false;
  if (!storage?.persistent && state.vault.places.length) {
    notice(msg('Geçici arşiv açıkken dil değiştirilemez. JSON yedeği indirip arşivi yeni bir sekmede aç.'), [], true);
    return false;
  }
  return true;
}, error => notice(error, [], true));
void start();
