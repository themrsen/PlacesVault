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

  // A list the person sorted consistently is their own answer for places of the kinds it holds, so those come ticked.
  const kind = { lists: trip, sourceCategory: 'Kültür derneği' };
  const sorted = ['Ada', 'Bora', 'Cem'].map(name => settled(name, 'Kültür', kind));
  const plan = categoryPlan({ places: [...sorted, makePlace({ name: 'Zeytin', ...kind })], categories: ['Kültür'] });
  assert.deepEqual(plan.groups.map(group => [group.key, group.name, group.isNew, group.places.length]), [['list:kultur', 'Kültür', false, 1]]);
  // With no Google type, or only a general one, the list's answer is a guess to check.
  for (const sourceCategory of ['', 'Yemek ve içecek']) {
    const guessed = categoryPlan({ places: [...sorted, makePlace({ name: 'Zeytin', lists: trip, sourceCategory })], categories: ['Kültür'] });
    assert.deepEqual([guessed.groups.length, guessed.guesses.map(group => group.name)], [0, ['Kültür']], sourceCategory);
  }
  // A different kind of place saved in the same list, here a hospital in a list of pizzerias, takes nothing from it.
  const pizza = ['Napoli - Pizza'];
  const pizzerias = ['Uno', 'Due', 'Tre'].map(name => settled(name, 'Pizzacılar', { lists: pizza, sourceCategory: 'Pizza Teslimatı' }));
  const hospital = makePlace({ name: 'Northgate', lists: pizza, sourceCategory: 'Tam Teşekküllü Hastane' });
  const stray = makePlace({ name: 'Yeni Yer', lists: pizza, sourceCategory: 'Oyuncakçı' });
  const mixed = categoryPlan({ places: [...pizzerias, hospital, stray], categories: ['Pizzacılar'] });
  assert.deepEqual([...mixed.groups, ...mixed.guesses].map(group => [group.name, group.places.map(place => place.name)]),
    [['Sağlık Hizmetleri', ['Northgate']]], 'The toy shop, a kind the list never held, gets no proposal');
  assert.equal(categoryPlan({ places: [makePlace({ name: 'Yer', sourceCategory: 'Ortopedi kliniği' })], categories: [] }).groups[0].key, 'health');
});

test('personal evidence suggests unknown types and words only for review', () => {
  const known = ['Uno', 'Due', 'Tre'].map(name => settled('Tramonto ' + name, 'Evenings'));
  const services = ['North', 'South', 'West'].map(name => settled(name, 'Errands', { sourceCategory: 'Dry cleaner' }));
  const places = [makePlace({ name: 'Tramonto Roma' }), makePlace({ name: 'Clean', sourceCategory: 'Dry cleaner' })];
  const plan = categoryPlan({ places: [...known, ...services, ...places], categories: ['Evenings', 'Errands'] });
  assert.equal(plan.groups.length, 0);
  assert.deepEqual(places.map(p => proposedCategory(plan, p.id)), ['Evenings', 'Errands']);
  assert.deepEqual([...plan.learnedIds], places.map(p => p.id));
  assert.equal(places[0].category, '');
  const conflict = makePlace({ name: 'Tramonto Coffee', lists: ['Restaurants'] });
  assert.deepEqual(decide(known, [conflict]), [''], 'A familiar word cannot settle a name/list conflict');
  const target = places.slice(0, 1);
  assert.deepEqual(decide([...known.slice(0, 2), known[0], settled('Tramonto Quattro', 'Evenings', { categoryNew: true }),
    settled('***', 'Evenings')], target), ['']);
  assert.deepEqual(decide([...known, settled('Tramonto Uno', 'Work')], target), ['']);
  assert.deepEqual(decide(known, [
    makePlace({ name: 'Tramonto', city: 'Tramonto' }), makePlace({ name: 'Tramonto', sourceCategory: 'Food' }),
    makePlace({ name: 'Tramonto', sourceCategory: 'Dry cleaner' }), makePlace({ name: 'Tramonto', sourceCategory: 'Hospital' }),
    makePlace({ name: 'Tramonto', categorySuggestionDismissed: true }),
  ]), ['', '', '', 'Sağlık Hizmetleri', '']);
  const other = ['A', 'B', 'C'].map(name => settled('Zircon ' + name, 'Minerals'));
  assert.deepEqual(decide([...known, ...other], [makePlace({ name: 'Zircon Tramonto' })]), ['']);
});

test('English proposals reuse personal labels across locales and preserve custom spelling', () => {
  const places = ['Hospital', 'Coffee shop', 'Museum', 'Bookstore', 'Bus stop', 'Yoga studio', 'Brewery'].map(sourceCategory =>
    makePlace({ name: 'One', sourceCategory }));
  const plan = categoryPlan({ places, categories: ['Kafeler'] }, undefined, 'en-US');
  assert.deepEqual(places.map(p => proposedCategory(plan, p.id)),
    ['Health Care', 'Kafeler', 'Museums & Art', 'Shopping', 'Transport', 'Sports & Wellness', 'Bars & Nightlife']);
  assert.deepEqual(decide([], [places[0]], ['Health Care']), ['Health Care']);
});

test('typed examples teach names and short phrases for review when the next row lacks a type', () => {
  const examples = ['Bir', 'İki', 'Üç'].map(branch => settled('Mor Ada ' + branch, 'Local', { sourceCategory: 'Workshop' }));
  const places = ['Mor Ada Batı', 'Mor', 'Ada', 'Ada Mor', 'Mor Centro Ada'].map(name => makePlace({ name }));
  places.push(makePlace({ name: 'Mor Ada', sourceCategory: 'Electrician' }));
  const plan = categoryPlan({ places: [...examples, ...places], categories: ['Local'] });
  assert.equal(plan.groups.length, 0);
  assert.deepEqual([...plan.learnedIds], [places[0].id]);
  assert.deepEqual(decide([...examples, settled('Mor Ada Dört', 'Other')], places), places.map(() => ''));
  assert.deepEqual(decide(examples.slice(0, 2), places), places.map(() => ''));
  const typed = examples.map(place => ({ ...place, name: 'Sedefli ' + place.name }));
  assert.deepEqual(decide(typed, [makePlace({ name: 'Sedefli' })]), ['Local']);
});

test('multilingual names without a type remain optional and never override explicit types', () => {
  const names = ['Ada Tantuni', 'Sol Taquería', 'Smith Roastery', 'Mavi Künefe', 'Centro Comercial Sur', 'Σουβλάκι Άλφα', 'Five Guys'];
  const places = names.map(name => makePlace({ name }));
  const plan = categoryPlan({ places, categories: [] }, undefined, 'en-US');
  assert.equal(plan.groups.length, 0);
  assert.deepEqual(places.map(p => proposedCategory(plan, p.id)), ['Restaurants', 'Restaurants', 'Cafés', 'Bakeries & Desserts', 'Shopping', 'Restaurants', 'Restaurants']);
  assert.deepEqual(decide([], [makePlace({ name: 'Five Guys', sourceCategory: 'Hospital' })]), ['Sağlık Hizmetleri']);
});

test('personal votes cannot break ties between competing name signals', () => {
  const prior = ['One', 'Two', 'Three'].map(name => settled('Tramonto ' + name, 'Evenings', { sourceCategory: 'Workshop' }));
  const cases = [
    { name: 'Tramonto Cafe Restaurant' },
    { name: 'Tramonto Bakery & Coffee' },
    { name: 'Tramonto Cafe Restaurant', sourceCategory: 'Restaurant' },
    { name: 'Tramonto Cafe Restaurant', lists: ['Coffee'] },
    { name: 'Castle Park', sourceCategory: 'Tourist attraction' },
  ].map(place => makePlace(place));
  const plan = categoryPlan({ places: [...prior, ...cases], categories: ['Evenings'] }, undefined, 'en-US');
  assert.deepEqual(cases.map(place => proposedCategory(plan, place.id)), ['', '', 'Restaurants', 'Cafés', 'Attractions']);
});
