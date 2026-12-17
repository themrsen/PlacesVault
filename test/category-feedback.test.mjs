import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCategoryPlan, builtInCategories, categoryPlan, clearCategory, setManualCategory, undoCategoryPlan } from '../src/categorize.mjs';
import { applyAiAnswers, undoAiAnswers } from '../src/ai-categorize.mjs';
import { makePlace, mergePlace, parseJson } from '../src/places.mjs';
import { backupContent } from '../src/backup.mjs';
import { proposedCategory } from '../tools/category-eval.mjs';

test('confirmed corrections are local, type-specific and reversible', () => {
  const cafe = name => makePlace({ name, sourceCategory: 'Coffee shop' });
  const a = cafe('Alba');
  const b = cafe('Vento');
  const c = cafe('Sera');
  const initial = { places: [a, b, c], categories: [] };
  const names = new Map(initial.places.map(p => [p.id, 'Cafés']));
  const result = applyCategoryPlan(initial, new Map([[a.id, 'Study'], [b.id, 'Cafés']]), names);
  const [first, second] = result.vault.places;
  assert.equal(first.categoryReview, 'changed');
  assert.equal(second.categoryReview, 'kept');
  assert.equal(clearCategory(first).categoryReview, undefined);
  assert.deepEqual(undoCategoryPlan(result.vault, result).places, initial.places);
  const moved = setManualCategory(second, 'Study');
  const removed = setManualCategory(second, '');
  assert.equal(removed.categoryReview, 'removed');
  assert.equal(mergePlace(b, moved).categoryReview, 'changed');
  const other = makePlace({ name: 'Leaf', sourceCategory: 'Tea house' });
  const planFor = rows => categoryPlan({ places: [...rows, c, other], categories: ['Study', 'Cafés'] }, undefined, 'en-US');
  const plan = planFor([first, moved]);
  assert.equal(proposedCategory(plan, c.id), 'Study');
  assert.ok(plan.learnedIds.has(c.id));
  assert.equal(plan.guesses[0].places[0].id, c.id);
  assert.equal(proposedCategory(plan, other.id), 'Cafés');
  for (const prior of [[first, first], [first, second], [first, moved, removed], [first, moved, second],
    [first, { ...moved, sourceCategory: '' }], [first, { ...moved, sourceCategory: 'Food' }],
    [first, { ...moved, sourceCategory: 'Tourist attraction' }]]) {
    assert.equal(proposedCategory(planFor(prior), c.id), 'Cafés');
  }
  const restored = parseJson(backupContent(result.vault), 'backup.json');
  assert.deepEqual(restored.places.map(p => p.categoryReview), ['changed', 'kept', undefined]);
  assert.equal(makePlace({ ...a, categoryReview: 'invalid' }).categoryReview, undefined);
  const ai = applyAiAnswers(result.vault, new Map([[a.id, 'Library']]), new Map([[a.id, 'Study']]));
  assert.equal(ai.vault.places[0].categoryReview, undefined);
  assert.equal(undoAiAnswers(ai.vault, ai).places[0].categoryReview, 'changed');
});

test('the dictionary expands recognition without creating raw type categories', () => {
  assert.equal(builtInCategories.length, 19);
  const places = ['Αρχαιολογικό Μουσείο', 'Αρτοποιείο Νέα', 'Mercadona', 'Starbucks', 'Basic-Fit', 'CafeX', 'Ikeanna'].map(name => makePlace({ name }));
  const plan = categoryPlan({ places, categories: [] }, undefined, 'en-US');
  assert.equal(plan.groups.length, 0);
  assert.deepEqual(places.map(p => proposedCategory(plan, p.id)), ['Museums & Art', 'Bakeries & Desserts', 'Shopping', 'Cafés', 'Sports & Wellness', '', '']);
  const mixed = makePlace({ name: 'IKEA', sourceCategory: 'Restaurant' });
  const unknown = Array.from({ length: 400 }, (_, i) => makePlace({ name: 'Example ' + i, sourceCategory: 'Custom type ' + Math.floor(i / 10) }));
  const other = categoryPlan({ places: [mixed, ...unknown], categories: [] });
  assert.deepEqual(other.groups.map(g => g.name), ['Restoranlar']);
  assert.equal(other.guesses.length, 0);
});

test('automatic categories get reversible display labels without merging personal folders', async () => {
  const { categoryAliases } = await import('../src/categorize.mjs');
  const vault = { categories: ['Restoranlar', 'Kafeler', 'Cafés', 'Plajlar', 'Müzeler ve Sanat', 'Shopping'],
    places: ['Restoranlar', 'Kafeler', 'Cafés', 'Shopping'].map(category => ({ category, categoryReview: 'kept' }))
      .concat([{ category: 'Plajlar', categoryNew: true }, { category: 'Müzeler ve Sanat' }]) };
  const en = categoryAliases(vault, 'en-US');
  assert.deepEqual([...en.display], [['Restoranlar', 'Restaurants'], ['Plajlar', 'Beaches']]);
  assert.equal(en.original.get('restaurants'), 'Restoranlar');
  assert.equal(categoryAliases(vault, 'tr').display.get('Shopping'), 'Alışveriş');
  assert.equal(vault.places[0].category, 'Restoranlar');
});
