import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backupContent } from '../src/backup.mjs';
import { categoryPlan, googleTypeRule, normalizeVaultLabels, tagSuggestions } from '../src/categorize.mjs';
import { exportCsv, exportGeoJson, makePlace, mergePlace, parseCsv, parseJson } from '../src/places.mjs';
import { subtypeIndex } from '../src/subtypes.mjs';
import { archive } from './helpers/archive.mjs';
import { until } from './helpers/environment.mjs';
import { proposedCategory } from '../tools/category-eval.mjs';

const place = (name, sourceCategory, fields) => makePlace({ name, sourceCategory, ...fields });

test('all translated subtypes resolve to the same parent and stay out of the sidebar', () => {
  const places = [];
  for (const [label, { kind }] of subtypeIndex) {
    assert.equal(googleTypeRule(label)?.key, kind, label);
    places.push(place('Example', label));
  }
  const plan = categoryPlan({ places, categories: [] });
  assert.equal(plan.groups.length, 19);
  assert.equal(plan.guesses.length, 0);
  assert.equal(plan.groups.flatMap(group => group.places).length, places.length);
  const own = categoryPlan({ places: [place('Plain', 'Park')], categories: ['Parque canino'] });
  assert.equal(own.groups[0].name, 'Parklar ve Doğa');
});

test('one distinct name cue can suggest a category but cannot overrule type or conflicts', () => {
  const places = [
    place('Alfa Φαρμακείο'), place('Bravo Gym'), place('Cine Gym'), place('Gym', 'Food'),
    place('Paninoteca Luna', 'Food'), place('Aussichtspunkt', 'Tourist attraction'),
    place('Pharmacy Park', 'Library'), place('Pharmacy', 'Unknown'), place('Gymnastics'),
  ];
  const plan = categoryPlan({ places, categories: [] }, undefined, 'en-US');
  assert.deepEqual(places.map(p => proposedCategory(plan, p.id)),
    ['Health Care', 'Sports & Wellness', '', '', 'Restaurants', 'Viewpoints', 'Arts & Entertainment', '', '']);
  assert.deepEqual(plan.groups.flatMap(g => g.places), [places[6]]);
});

test('consistent corrections cross languages, keep uncertainty and respect removed or competing choices', () => {
  const fix = { categoryReview: 'changed', category: 'Pati' };
  const a = place('Uno', 'Parque canino', fix);
  const b = place('Dos', 'Πάρκο σκύλων', fix);
  const c = place('Tres', 'Köpek parkı');
  const plan = (...known) => categoryPlan({ places: [...known, c], categories: ['Pati'] });
  assert.equal(plan(a, b).guesses[0].name, 'Pati');
  assert.ok(plan(a, b).learnedIds.has(c.id));
  for (const known of [[a, a], [a, { ...b, categoryNew: true }], [a, b, place('Cuatro', 'Dog park', { categoryReview: 'removed', categorySuggestionDismissed: true })],
    [a, b, place('Otro', 'Dog park', { categoryReview: 'kept', category: 'Parklar ve Doğa' })]]) {
    assert.equal(plan(...known).groups[0].name, 'Parklar ve Doğa');
  }
  const names = [place('Pizza Uno', '', fix), place('Pizzeria Due', '', fix), place('Pizza Coffee', '', fix),
    place('Gamma Pizza'), place('Delta Pizza', 'Pizzeria'), place('Pizza Zeta', '', { lists: ['Museums'] })];
  const result = categoryPlan({ places: names, categories: ['Pati'] });
  assert.deepEqual(names.slice(3).map(p => proposedCategory(result, p.id)), ['Pati', 'Restoranlar', '']);
  assert.equal(result.guesses[0].name, 'Pati');
});

test('suggested tags have a source, never repeat a translation and ignore notes and unrelated names', () => {
  const cafe = place('Museum Espresso', 'Kahve dükkanı', { tags: ['A'], note: 'Ice cream', sourceNotes: [{ text: 'Sushi' }] });
  assert.deepEqual(tagSuggestions(cafe, [], 'en-US'), [{ label: 'Coffee', reason: 'type' }, { label: 'Espresso', reason: 'name' }]);
  assert.deepEqual(tagSuggestions({ ...cafe, personalTags: ['Coffee', 'ESPRESSO'] }, []), []);
  assert.deepEqual(tagSuggestions(place('Museum Espresso', 'Hospital'), []), []);
  assert.deepEqual(tagSuggestions(place('Pizza Sushi Ramen Burger', 'Restaurant'), []).map(t => t.label), ['Pizza', 'Suşi', 'Ramen']);
  assert.deepEqual(tagSuggestions(place('Park', 'Parque para perros'), []), [{ label: 'Köpek parkı', reason: 'type' }]);
  assert.deepEqual(tagSuggestions(place('Gym Cine'), []), []);
});

test('a tag habit needs three distinct matching places, no ties and enough support', () => {
  const sample = (name, personalTags = ['Rutin']) => place(name, 'Dog park', { personalTags });
  const a = sample('A');
  const b = sample('B');
  const c = sample('C', ['Rutin', 'Köpek parkı', 'Tag | literal', 'x'.repeat(60)]);
  const target = place('New', 'Parque canino', { personalTags: ['Dog park'] });
  const tags = (...rows) => tagSuggestions(target, rows);
  assert.deepEqual(tags(a, a, b, target, sample('New'), sample('***'), place('X', 'City park', { personalTags: ['Rutin'] })), []);
  assert.deepEqual(tags(a, b, c, sample('D', ['Weekend'])), [{ label: 'Rutin', reason: 'personal' }]);
  assert.deepEqual(tags(a, b, c, sample('D', ['Other']), sample('E', ['Other'])), []);
  assert.deepEqual(tags(...['A', 'B', 'C'].map(name => sample(name, ['A', 'B']))), []);
  assert.deepEqual(tagSuggestions({ ...target, personalTags: ['Rutin', 'Dog park'] }, [a, b, c]), []);
});

test('source labels and feedback survive JSON, CSV, GeoJSON and refresh without leaking stale labels', () => {
  const original = place('Example', 'Türk', { category: 'Other', categoryReview: 'changed', categoryLabelSource: 'list',
    personalTags: ['A'], tags: ['B'], lists: ['Example'], latitude: 40, longitude: -3 });
  const vault = normalizeVaultLabels({ places: [original], categories: ['Other'] }, true);
  const [p] = vault.places;
  assert.equal(p.originalSourceCategory, 'Türk');
  assert.equal(p.sourceCategory, 'Türk restoranı');
  for (const row of [parseJson(backupContent(vault), 'backup.json'), parseCsv(exportCsv([p]), 'data.csv'),
    parseJson(JSON.stringify(exportGeoJson([p])), 'places.geojson')]) {
    for (const key of ['originalSourceCategory', 'sourceCategory', 'categoryReview', 'categoryLabelSource', 'personalTags', 'tags', 'lists']) {
      assert.deepEqual(row.places[0][key], p[key], key);
    }
  }
  const plain = place('Example');
  assert.equal(mergePlace(plain, p).originalSourceCategory, 'Türk');
  const fresh = place('Example', 'Turkish restaurant', { categoryLabelSource: 'details' });
  assert.equal(mergePlace(p, fresh, { refreshGoogleDetails: true }).originalSourceCategory, undefined);
  const removed = place('Example', 'Türk', { categoryReview: 'removed', categorySuggestionDismissed: true });
  assert.equal(mergePlace(plain, removed).categoryReview, 'removed');
});

test('translated type search and clickable suggestions preserve draft, cancellation and tag boundaries', async t => {
  const p = place('Sol', 'Parque canino', { personalTags: ['Day | night'], tags: ['Source'] });
  const q = place('Terra', 'Türk', { categoryLabelSource: 'list' });
  const app = await archive(t, { vault: { places: [p, q], categories: [] } });
  const { $, document, input, visibleRows, close, fire, storage, submit } = app;
  const field = key => $('place-form').elements.namedItem(key);
  const box = $('tag-suggestions');
  for (const query of ['dog park', 'köpek parkı', 'parque canino']) {
    input('search', query, 'input');
    assert.equal(visibleRows().length, 1);
  }
  const edit = target => document.querySelector(`[data-action="edit-place"][data-id="${target.id}"]`).click();
  edit(p);
  assert.equal(box.firstChild.title, 'Yer türünden');
  field('personalTags').value = 'a'.repeat(495);
  fire(field('personalTags'), 'input');
  assert.ok(box.hidden);
  field('personalTags').value = '';
  fire(field('personalTags'), 'input');
  box.firstChild.click();
  assert.equal(field('personalTags').value, 'Köpek parkı');
  assert.equal(document.activeElement, field('personalTags'));
  close('place-dialog');
  await app.answer(true);
  assert.deepEqual((await storage.read()).places[0].personalTags, ['Day | night']);
  edit(p);
  box.firstChild.click();
  assert.ok(box.hidden);
  submit('place-form');
  await until(() => !$('place-dialog').open);
  const [saved] = (await storage.read()).places;
  assert.deepEqual(saved.personalTags, ['Day | night', 'Köpek parkı']);
  assert.deepEqual(saved.tags, ['Source']);
  input('search', '', 'input');
  edit(q);
  assert.ok([...$('source-details').querySelectorAll('dd')].some(item => item.textContent === 'Türk'));
  close('place-dialog');
  app.action('add-place');
  field('name').value = 'Sol Pizzería';
  fire(field('name'), 'input');
  assert.equal(box.firstChild.title, 'Yer adından');
});

test('town names require corroboration from the address and only appear for review', () => {
  const town = fields => place('Porto', '', { address: '4000 Porto, Portugal', ...fields });
  const places = [town(), town({ address: 'Porto 100 01, Portugal' }), town({ address: 'Porto, Portugal' }),
    town({ address: 'Rua Nova 3, 4000 Porto, Portugal' }), town({ rating: 4 }), town({ name: 'Barca' }),
    town({ sourceCategory: 'Unspecified business' }), town({ sourceCategory: 'Hospital' }), town({ address: 'Porto' })];
  const result = categoryPlan({ places, categories: [] }, undefined, 'en-US');
  assert.deepEqual(result.guesses.map(g => [g.name, g.places]), [['Cities & Regions', places.slice(0, 3)]]);
  assert.deepEqual(result.groups.map(g => g.name), ['Health Care']);
});
