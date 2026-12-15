import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlace } from '../src/places.mjs';
import { categoryPlan } from '../src/categorize.mjs';
import { proposedCategory } from '../tools/category-eval.mjs';

const settled = (name, category, extra = {}) => makePlace({ name, category, ...extra });
const decide = (known, incoming, categories = [...new Set(known.map(place => place.category).filter(Boolean))]) => {
  const plan = categoryPlan({ places: [...known, ...incoming], categories }, new Set(incoming.map(place => place.id)));
  return incoming.map(place => proposedCategory(plan, place.id));
};

test('the person\'s own category names replace the built-in names once their habit is clear', () => {
  const habit = [settled('Pizzeria Uno', 'Yeme içme'), settled('Lokanta Iki', 'yeme içme')];
  assert.deepEqual(decide(habit, [makePlace({ name: 'Trattoria Tre' })]), ['Yeme içme']);
  const incoming = makePlace({ name: 'Osteria', sourceCategory: 'Restoran' });
  const plan = categoryPlan({ places: [...habit, incoming], categories: ['Yeme içme'] }, new Set([incoming.id]));
  assert.deepEqual(plan.groups.map(group => [group.name, group.isNew]), [['Yeme içme', false]], 'No separate "Restoranlar" category appears');

  // One example, a split habit, or categories still waiting for review do not teach anything.
  assert.deepEqual(decide([settled('Pizzeria Uno', 'Yeme içme')], [makePlace({ name: 'Trattoria Tre' })]), ['Restoranlar']);
  const split = [settled('Pizzeria Uno', 'Yeme içme'), settled('Lokanta Iki', 'Akşam'), settled('Burger Dört', 'Akşam'),
    settled('Sushi Beş', 'Yeme içme')];
  assert.deepEqual(decide(split, [makePlace({ name: 'Trattoria Tre' })]), ['Restoranlar']);
  const waiting = [settled('Pizzeria Uno', 'Yeme içme', { categoryNew: true }), settled('Lokanta Iki', 'Yeme içme', { categoryNew: true })];
  assert.deepEqual(decide(waiting, [makePlace({ name: 'Trattoria Tre' })]), ['Restoranlar']);
});

test('a list the person has categorized consistently passes its category to new places the rules cannot read', () => {
  const trip = ['Kuzey gezisi'];
  const known = [
    settled('Ada', 'Kültür', { lists: trip }), settled('Bora', 'Kültür', { lists: trip }),
    settled('Cem', 'kültür', { lists: trip }), makePlace({ name: 'Dora', lists: trip }),
  ];
  assert.deepEqual(decide(known, [makePlace({ name: 'Zeytin', lists: trip }), makePlace({ name: 'Pastane Elif', lists: trip })]),
    ['Kültür', 'Fırınlar ve Tatlıcılar'], 'Readable names still follow the rules');

  // Too few settled places, a mostly uncategorized list, a mixed list, or lists that disagree teach nothing.
  assert.deepEqual(decide(known.slice(0, 2), [makePlace({ name: 'Zeytin', lists: trip })]), ['']);
  const sparse = [...known, ...['E', 'F', 'G'].map(name => makePlace({ name, lists: trip }))];
  assert.deepEqual(decide(sparse, [makePlace({ name: 'Zeytin', lists: trip })]), ['']);
  const mixed = [...known.slice(0, 3), settled('Deniz', 'Gece', { lists: trip })];
  assert.deepEqual(decide(mixed, [makePlace({ name: 'Zeytin', lists: trip })]), ['']);
  const other = ['Güney gezisi'].flatMap(list => ['H', 'I', 'J'].map(name => settled(name, 'Doğa', { lists: [list] })));
  assert.deepEqual(decide([...known, ...other], [makePlace({ name: 'Zeytin', lists: ['Kuzey gezisi', 'Güney gezisi'] })]), ['']);
  assert.deepEqual(decide([...known, ...other], [makePlace({ name: 'Zeytin', lists: ['Kuzey gezisi', 'Boş liste'] })]), ['Kültür']);
});

test('places being decided now do not teach themselves, and the whole-archive preview uses the learned names', () => {
  const trip = ['Kuzey gezisi'];
  const incoming = ['Ada', 'Bora', 'Cem', 'Zeytin'].map(name => makePlace({ name, lists: trip }));
  assert.deepEqual(decide([], incoming), ['', '', '', '']);

  const habit = [settled('Pizzeria Uno', 'Yeme içme'), settled('Lokanta Iki', 'Yeme içme')];
  const { guesses } = categoryPlan({ places: [...habit, makePlace({ name: 'Trattoria Tre' })], categories: ['Yeme içme'] });
  assert.deepEqual(guesses.map(group => [group.key, group.name, group.places.length]), [['restaurants', 'Yeme içme', 1]]);

  // A list the person sorted consistently is their own answer, so it comes ticked rather than as a guess.
  const sorted = ['Ada', 'Bora', 'Cem'].map(name => settled(name, 'Kültür', { lists: trip }));
  const plan = categoryPlan({ places: [...sorted, makePlace({ name: 'Zeytin', lists: trip })], categories: ['Kültür'] });
  assert.deepEqual(plan.groups.map(group => [group.key, group.name, group.isNew, group.places.length]), [['list:kultur', 'Kültür', false, 1]]);
});
