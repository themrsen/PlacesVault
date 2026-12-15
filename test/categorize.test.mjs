import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCategoryPlan, categoryEmoji, categoryPlan, fullTypeLabel, normalizeVaultLabels, setManualCategory, skipCategorySuggestions, sourceCategoryRule, undoCategoryPlan } from '../src/categorize.mjs';
import { emptyVault, makePlace } from '../src/places.mjs';
import { planCapturedPlaces } from '../src/takeout.mjs';

const sizes = groups => groups.map(group => [group.name, group.places.length]);
const keysFor = plan => new Map([...plan.groups, ...plan.guesses].flatMap(group => group.places.map(place => [place.id, group.key])));
const chosen = groups => new Map(groups.flatMap(group => group.places.map(place => [place.id, group.name])));

test('known localized labels and type codes map to the same personal category', () => {
  const places = [
    { name: 'Örnek Patika', sourceCategory: 'Yürüyüş Alanı' },
    { name: 'Ruta Norte', sourceCategory: 'hiking_area' },
    { name: 'Vereda del Río', sourceCategory: 'Zona de senderismo' },
    { name: 'Örnek Lokanta', sourceCategory: 'İran Restoranı' },
    { name: 'Kurgu Café', sourceCategory: 'Yiyecek ve içecek' },
    { name: 'Yanlış Café', sourceCategory: 'Yiyecek ve içecek', category: 'My places' },
    { name: 'Unknown Cafe' },
    { name: 'Café Restaurant', sourceCategory: 'Food' },
    { name: 'Park', sourceCategory: 'Bilinmeyen tür' },
  ].map(makePlace);
  const vault = { places, categories: ['Kafeler', 'My places'] };
  const plan = categoryPlan(vault);
  assert.deepEqual(sizes(plan.groups), [['Yürüyüş', 3], ['Restoranlar', 1]]);
  // Names are guesses: they wait for the person under "Emin olmadıklarım".
  assert.deepEqual(sizes(plan.guesses), [['Kafeler', 2]]);
  assert.deepEqual(plan.guesses[0].places, [places[4], places[6]]);
  assert.deepEqual([plan.groups[0].isNew, plan.guesses[0].isNew], [true, false]);
  assert.equal(plan.considered, 8);
  assert.equal(categoryEmoji('Kafeler'), '☕');
  assert.equal(categoryEmoji('Hiking'), '🥾');
});

test('more local types are supported, a café inside a museum is a café, and unknown labels still require a decision', () => {
  const places = [
    { name: 'Örnek Dondurmacı', sourceCategory: 'Dondurma dükkanı' },
    { name: 'Örnek Büfe', sourceCategory: 'Sandviç dükkanı' },
    { name: 'Örnek Unlu Mamuller', sourceCategory: 'Hamur İşi' },
    { name: 'Örnek Meydan', sourceCategory: 'Turistik Yer' },
    { name: 'Örnek Orman', sourceCategory: 'Ulusal Orman' },
    { name: 'Örnek Ada', sourceCategory: 'Ada' },
    { name: 'Teatro de Ejemplo' },
    { name: 'Miradouro de Exemplo', sourceCategory: 'Turistik Yer' },
    { name: 'Museum Café' },
    { name: 'Örnek Kahveci', sourceCategory: 'Kafe', category: 'Kahvaltı listem' },
    { name: 'Bilinmeyen' },
  ].map(makePlace);
  const plan = categoryPlan({ places, categories: ['Kahvaltı listem'] });
  const selections = keysFor(plan);
  assert.deepEqual(places.map(place => selections.get(place.id)), [
    'bakeries', 'restaurants', 'bakeries', 'attractions', 'nature', 'settlements', 'culture', 'viewpoints',
    'cafes', undefined, undefined,
  ]);
  assert.deepEqual(plan.guesses.find(group => group.key === 'viewpoints').places, [places[7]]);
});

test('applying a preview writes only the chosen places, once, and a later capture keeps them', () => {
  const coffee = makePlace({ name: 'Café Central', sourceCategory: 'Kafe', mapsUrl: 'https://maps.google.com/?cid=1', lists: ['Trip'] });
  const trail = makePlace({ name: 'Camino', sourceCategory: 'Hiking area', mapsUrl: 'https://maps.google.com/?cid=2' });
  const vault = { ...emptyVault(), places: [coffee, trail] };
  const selected = chosen(categoryPlan(vault).groups.filter(group => group.key === 'cafes'));
  const categorized = applyCategoryPlan(vault, selected);
  assert.equal(categorized.applied.size, 1);
  assert.equal(categorized.vault.places[0].category, 'Kafeler');
  assert.equal(categorized.vault.places[0].categoryNew, undefined, 'A previewed category needs no second confirmation');
  assert.equal(categorized.vault.places[1].category, '');
  assert.equal(applyCategoryPlan(categorized.vault, selected).applied.size, 0);

  const seen = categorized.vault;
  const duplicate = makePlace({ name: 'Cafe Central', sourceCategory: 'Coffee shop', mapsUrl: 'https://www.google.com/maps?cid=1', lists: ['Another trip'] });
  const next = planCapturedPlaces(seen, [duplicate]);
  assert.equal(next.matched, 1);
  assert.equal(next.vault.places.length, 2);
  assert.deepEqual(next.vault.places[0].lists, ['Trip', 'Another trip']);
  assert.equal(next.vault.places[0].category, 'Kafeler');
  assert.equal(next.vault.places[1].category, '', 'A capture never writes a category');
  assert.equal(applyCategoryPlan(next.vault, selected).applied.size, 0);
});

test('older personal categories are localized and a short cuisine label gets its full type', () => {
  const place = makePlace({
    name: 'Örnek Lokanta', category: 'Restaurants', categoryNew: true, note: 'Hafta sonu',
    lists: ['Madrid'], rating: '4,8', sourceCategory: 'İran Restoranı',
    identities: ['maps-row:example|ornek lokanta|1'],
  });
  const existing = { ...place, sourceCategory: 'İran' };
  const custom = makePlace({ name: 'Café', category: 'Kahvaltı listem' });
  const vault = { places: [existing, custom], categories: ['Restaurants', 'Restoranlar', 'Kahvaltı listem', 'Bakeries & Desserts'] };
  const normalized = normalizeVaultLabels(vault);
  assert.deepEqual(normalized.categories, ['Restoranlar', 'Kahvaltı listem', 'Fırınlar ve Tatlıcılar']);
  assert.deepEqual(normalized.places, [{ ...existing, category: 'Restoranlar', sourceCategory: 'İran restoranı' }, custom]);
  assert.equal(normalizeVaultLabels(normalized), normalized);
});

test('short cuisine labels from list cards read as restaurants in the language Maps used', () => {
  assert.equal(sourceCategoryRule('Türk').key, 'restaurants');
  assert.equal(sourceCategoryRule('Japanese').key, 'restaurants');
  assert.equal(sourceCategoryRule('Mexicano').key, 'restaurants');
  assert.equal(fullTypeLabel('Türk'), 'Türk restoranı');
  assert.equal(fullTypeLabel('Japanese'), 'Japanese restaurant');
  assert.equal(fullTypeLabel('Mexicano'), 'Restaurante mexicano');
  assert.equal(fullTypeLabel('Müze'), 'Müze');
  const labels = (...sourceCategories) => normalizeVaultLabels({
    places: sourceCategories.map(sourceCategory => makePlace({ name: sourceCategory || 'Place', sourceCategory })), categories: [],
  }).places.map(place => place.sourceCategory);
  // "Vegan" and "Halal" read the same in several languages; the other labels in the archive decide.
  assert.deepEqual(labels('Vegan', 'Kafe', 'Pizza restoranı'), ['Vegan restoranı', 'Kafe', 'Pizza restoranı']);
  assert.deepEqual(labels('Vegan', 'Greek', 'Coffee shop'), ['Vegan restaurant', 'Greek restaurant', 'Coffee shop']);
  assert.deepEqual(labels('Halal', 'Restaurante gallego', ''), ['Restaurante halal', 'Restaurante gallego', '']);
  assert.deepEqual(labels('Halal', 'Seafood restaurant'), ['Halal restaurant', 'Seafood restaurant']);
  assert.deepEqual(labels('Vegan'), ['Vegan restoranı']);
});

test('manual removal is respected by an older preview and a later import', () => {
  const original = makePlace({ name: 'Park', sourceCategory: 'Park', mapsUrl: 'https://maps.google.com/?cid=18' });
  const vault = { places: [original], categories: [] };
  const selected = chosen(categoryPlan(vault).groups);
  const assigned = applyCategoryPlan(vault, selected).vault.places[0];
  const cleared = setManualCategory(assigned, '');
  assert.equal(cleared.categoryNew, undefined);
  assert.equal(cleared.categorySuggestionDismissed, true);
  const updated = planCapturedPlaces({ ...vault, places: [cleared] }, [original]).vault;
  assert.equal(applyCategoryPlan(updated, selected).applied.size, 0);
  assert.equal(updated.places[0].category, '');
  assert.equal(categoryPlan(updated).considered, 0);
});

test('category edge cases keep names stable and recognise starred hotel labels', () => {
  const legacy = { categories: ['Kafeler'], places: [makePlace({ name: 'Old', category: 'Cafés' })] };
  const normalized = normalizeVaultLabels(legacy);
  assert.equal(normalized.categories, legacy.categories);
  assert.equal(normalized.places[0].category, 'Kafeler');
  assert.equal(categoryEmoji('4 yıldızlı otel'), '🛏️');
  assert.equal(categoryEmoji(''), '');
  const preferred = categoryPlan({ categories: ['cafe', 'Kafeler'], places: [makePlace({ name: 'Corner', sourceCategory: 'Coffee shop' })] });
  assert.equal(preferred.groups[0].name, 'Kafeler');
  const place = makePlace({ name: 'Corner', category: 'kafeler', categoryNew: true });
  const renamed = setManualCategory(place, 'Kafeler');
  assert.equal(renamed.category, 'Kafeler');
  assert.equal(renamed.categoryNew, true);
});

test('longer Google types are read by their head word, and many places of an unknown type make a new category', () => {
  const rule = label => categoryPlan({ places: [makePlace({ name: 'Yer', sourceCategory: label })], categories: [] }).groups[0]?.key;
  assert.equal(rule('Arkeoloji müzesi'), 'museums');
  assert.equal(rule('Butik otel'), 'stays');
  assert.equal(rule('Natural history museum'), 'museums');
  assert.equal(rule('Iglesia católica'), 'worship');
  assert.equal(rule('Kitapçı ve kafe'), undefined, 'Two kinds joined by "ve" stay undecided');
  assert.equal(rule('Yerel ürünler'), undefined);
  assert.equal(sourceCategoryRule('Arkeoloji müzesi'), undefined, 'Personal category names are not read by head word');

  const many = (label, count, extra = {}) => Array.from({ length: count }, (_, index) => makePlace({ name: `${label} ${index}`, sourceCategory: label, ...extra }));
  const places = [...many('şarap imalathanesi', 8), ...many('Eczane', 7), ...many('Yiyecek ve içecek', 9), ...many('Kafe', 2)];
  const plan = categoryPlan({ places, categories: ['Şarap İmalathanesi'] });
  assert.deepEqual(plan.groups.map(group => [group.key, group.name, group.emoji, group.isNew, group.places.length]), [
    ['type:sarap imalathanesi', 'Şarap İmalathanesi', '', false, 8],
    ['cafes', 'Kafeler', '☕', true, 2],
  ]);
  const fresh = categoryPlan({ places: many('şarap imalathanesi', 8), categories: [] });
  assert.deepEqual([fresh.groups[0].name, fresh.groups[0].isNew], ['Şarap imalathanesi', true]);
});

test('category names get an emoji: built-in ones their own, others from their words, then from the rules', () => {
  assert.deepEqual(['Restoranlar', 'Bakeries & Desserts', 'Tatlı Dükkanı', 'Hamburgerciler', 'Madrid - Pizza', 'Ev yemekleri',
    'Burger Bar', 'Akvaryum', 'Bilim akvaryumu', 'Hafta sonu', 'Camino de Santiago'].map(categoryEmoji),
  ['🍽️', '🥐', '🍰', '🍔', '🍕', '🍽️', '🍔', '📷', '📷', '', '']);
});

test('Google types the rules once missed are sorted, and a price read as a type is dropped', () => {
  assert.deepEqual(['Tatlı Dükkanı', 'Hamburger', 'Helal', 'Kafeterya', 'Yemekli birahane', 'Peynirci', 'Bazilika', 'Stadyum',
    'Önemli Kültürel Nokta', 'Etkinlik Mekânı', 'Vahşi Yaşam ve Safari Parkı', 'Seyir Balkonu', '4 yıldızlı otel', 'Doktor']
    .map(type => sourceCategoryRule(type)?.key ?? null),
  ['bakeries', 'restaurants', 'restaurants', 'cafes', 'bars', 'shopping', 'worship', 'wellness', 'history', 'culture', 'attractions',
    'viewpoints', 'stays', null]);
  assert.equal(fullTypeLabel('Hamburger'), 'Hamburger restoranı');
  const priced = makePlace({ name: 'Priced', sourceCategory: 'L 20–40', categoryLabelSource: 'list' });
  const typed = makePlace({ name: 'Typed', sourceCategory: 'Kafe', categoryLabelSource: 'list' });
  const vault = normalizeVaultLabels({ places: [priced, typed], categories: [] });
  assert.deepEqual(vault.places.map(place => [place.sourceCategory, place.categoryLabelSource]), [['', ''], ['Kafe', 'list']]);
  assert.equal(vault.places[1], typed);
  for (const label of ['€€', '20–40 €', 'TL 100-200', '200+ TL']) assert.equal(normalizeVaultLabels({ places: [makePlace({ name: label, sourceCategory: label })], categories: [] }).places[0].sourceCategory, '', label);
});

test('a learned list and a rule that land on the same category make one row', () => {
  const lists = ['Hafta sonu'];
  const settled = name => makePlace({ name, lists, category: 'Restoranlar' });
  const typed = makePlace({ name: 'Helal Yer', sourceCategory: 'Helal' });
  const listed = makePlace({ name: 'Bir Yer', lists });
  const plan = categoryPlan({ places: [settled('A'), settled('B'), settled('C'), typed, listed], categories: ['Restoranlar'] });
  assert.deepEqual(plan.groups.map(group => [group.key, group.name, group.places.map(place => place.name)]),
    [['restaurants', 'Restoranlar', ['Helal Yer', 'Bir Yer']]]);
  // Listed first, the learned list's row keeps its key and the rule's place joins it.
  const reversed = categoryPlan({ places: [settled('A'), settled('B'), settled('C'), listed, typed], categories: ['Restoranlar'] });
  assert.deepEqual(reversed.groups.map(group => [group.key, group.places.length]), [['list:restoranlar', 2]]);
});

test('an applied preview uses existing spellings, and taking it back clears only what it wrote', () => {
  const first = makePlace({ name: 'First' });
  const second = makePlace({ name: 'Second' });
  const chosen = makePlace({ name: 'Chosen', category: 'Akşam' });
  const vault = { places: [first, second, chosen], categories: ['Akşam'] };
  const unchanged = applyCategoryPlan(vault, new Map([['missing', 'Kahve'], [first.id, '  ']]));
  assert.equal(unchanged.vault, vault);
  assert.deepEqual(unchanged.created, []);
  const result = applyCategoryPlan(vault, new Map([[first.id, ' akşam '], [second.id, 'Kahve'], [chosen.id, 'Kahve']]));
  assert.deepEqual(result.vault.places.map(place => place.category), ['Akşam', 'Kahve', 'Akşam']);
  assert.deepEqual(result.vault.categories, ['Akşam', 'Kahve']);
  assert.deepEqual(result.created, ['Kahve']);
  assert.deepEqual([...result.applied], [[first.id, 'Akşam'], [second.id, 'Kahve']]);

  const undone = undoCategoryPlan(result.vault, result);
  assert.deepEqual(undone.places.map(place => place.category), ['', '', 'Akşam']);
  assert.deepEqual(undone.categories, ['Akşam']);
  // A place moved by hand afterwards stays, and a new category someone else filled stays too.
  const moved = { ...result.vault, places: result.vault.places.map(place => place.id === first.id ? { ...place, category: 'Gece' } : place)
    .concat(makePlace({ name: 'Third', category: 'kahve' })) };
  const partly = undoCategoryPlan(moved, result);
  assert.deepEqual(partly.places.map(place => place.category), ['Gece', '', 'Akşam', 'kahve']);
  assert.deepEqual(partly.categories, ['Akşam', 'Kahve']);
});

test('places left out stop being proposed, and taking that back proposes them again unless they moved', () => {
  const left = makePlace({ name: 'Ada Pastanesi' });
  const sorted = makePlace({ name: 'Bir Fırın', category: 'Fırınlar ve Tatlıcılar' });
  const already = makePlace({ name: 'Cafe Pastane', categorySuggestionDismissed: true });
  const later = makePlace({ name: 'Deniz Pastanesi' });
  const vault = { places: [left, sorted, already, later], categories: ['Fırınlar ve Tatlıcılar'] };
  const none = skipCategorySuggestions(vault, new Set([sorted.id, already.id, 'missing']));
  assert.equal(none.vault, vault, 'Nothing to leave out keeps the same vault');
  assert.equal(none.skipped.size, 0);
  const result = skipCategorySuggestions(vault, new Set([left.id, sorted.id, already.id, later.id]));
  assert.deepEqual([...result.skipped], [left.id, later.id]);
  assert.deepEqual(result.vault.places.map(place => place.categorySuggestionDismissed), [true, undefined, true, true]);
  assert.deepEqual(categoryPlan(result.vault).groups, []);
  assert.deepEqual(categoryPlan(result.vault).guesses, []);
  // A place given a category by hand in the meantime is left alone.
  const moved = { ...result.vault, places: result.vault.places.map(place => place.id === later.id ? setManualCategory(place, 'Tatlı') : place) };
  const undone = undoCategoryPlan(moved, { applied: new Map(), created: [], skipped: result.skipped });
  assert.deepEqual(undone.places.map(place => [place.category, place.categorySuggestionDismissed]), [
    ['', undefined], ['Fırınlar ve Tatlıcılar', undefined], ['', true], ['Tatlı', undefined],
  ]);
  assert.equal('categorySuggestionDismissed' in undone.places[0], false);
});
