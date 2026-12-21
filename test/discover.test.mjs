import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { discoveryCatalog, discoveryCandidates, discoveryChoices, discoveryPair, discoveryStats } from '../src/discover.mjs';

const now = Date.parse('2026-12-20T12:00:00Z');
const day = 86400000;
const place = (name, fields = {}) => makePlace({ name, ...fields });
const catalog = places => discoveryCatalog(places).entries;

test('discovery groups real cities and countries and respects categories, visits and closure', () => {
  const saved = [
    place('Lunch', { city: 'Madrid', country: 'ES', category: 'Restaurants', sourceCategory: 'Cafe' }),
    place('Coffee', { city: 'Madrid', country: 'España', sourceCategory: 'Coffee shop' }),
    place('Park', { city: 'Madrid', country: 'Spain', category: 'Parks & Nature' }),
    place('Another Madrid', { city: 'Madrid', country: 'US', category: 'Restaurants' }),
    place('Closed', { city: 'Madrid', country: 'Spain', category: 'Restaurants', sourceStatus: 'closed_permanently' }),
    place('Gone', { sourceStatus: 'removed' }), place('Renovation', { sourceStatus: 'closed_temporarily' }),
    place('Visited', { category: 'Restaurants', visitStatus: 'visited' }), place('Unknown'),
  ];
  const { entries, areas } = discoveryCatalog(saved);
  assert.equal(areas.length, 3);
  assert.deepEqual([areas[0].city, areas[0].country, areas[0].count, areas[0].available], ['Madrid', 'İspanya', 4, 3]);
  const names = interest => discoveryCandidates(entries, interest).map(({ place }) => place.name);
  assert.deepEqual(names('food'), ['Lunch', 'Another Madrid']);
  assert.deepEqual(names('coffee'), ['Coffee']);
  assert.deepEqual(names('explore'), ['Park']);
  assert.deepEqual(names('all'), ['Lunch', 'Coffee', 'Park', 'Another Madrid', 'Unknown']);
});

test('recommendations are unique, prefer forgotten saves and rotate through other available records', () => {
  const entries = catalog([
    place('Planned', { visitStatus: 'planned', sourceCategory: 'Restaurant', lists: ['A', 'B'], rating: '4.8' }),
    place('Old cafe', { savedAt: now - 100 * day, sourceCategory: 'Cafe' }),
    place('New cafe', { savedAt: now - 2 * day, sourceCategory: 'Cafe' }),
    place('Old park', { category: 'Parks & Nature', savedAt: now - 95 * day }),
    place('Shop', { category: 'Shopping' }), place('Unknown'),
  ]);
  const pick = (candidates, seen = new Set()) => discoveryChoices(candidates, seen, now, () => 0);
  assert.deepEqual(pick([]), []);
  const first = pick(entries);
  assert.deepEqual(first.map(choice => choice.role), ['favorite', 'rediscover', 'surprise']);
  assert.equal(first[0].entry.place.name, 'Planned');
  assert.equal(first[1].entry.place.name, 'Old cafe');
  const firstIds = first.map(choice => choice.entry.place.id);
  assert.equal(new Set(firstIds).size, 3);
  const second = pick(entries, new Set(firstIds));
  assert.ok(second.every(choice => !firstIds.includes(choice.entry.place.id)));
  const history = new Set([...firstIds, ...second.map(choice => choice.entry.place.id)]);
  assert.deepEqual(new Set(pick(entries, history).map(choice => choice.entry.place.id)), new Set(firstIds));
  assert.equal(pick([entries[1]])[0].role, 'rediscover');
  assert.equal(pick([entries[0]])[0].role, 'favorite');
  assert.deepEqual(pick([entries[0], entries[2]]).map(choice => choice.role), ['favorite', 'another']);
  assert.equal(pick(entries.slice(0, 4), new Set(firstIds)).length, 3);
});

test('pairs use complementary types, real positions and the nearest appropriate companion', () => {
  const entries = catalog([
    place('Restaurant', { category: 'Restaurants', latitude: 40, longitude: -3 }),
    place('Overlapping pin', { category: 'Cafés', latitude: 40, longitude: -3.00001 }),
    place('Far east', { category: 'Cafés', latitude: 39.999, longitude: -3.1 }),
    place('Far south', { category: 'Cafés', latitude: 39, longitude: -3 }),
    place('Second best', { category: 'Cafés', latitude: 40.003, longitude: -3 }),
    place('Nearest', { category: 'Bakeries & Desserts', latitude: 40.004, longitude: -3 }),
    place('Further north', { category: 'Cafés', latitude: 40.01, longitude: -3 }),
    place('Closed cafe', { category: 'Cafés', latitude: 40.001, longitude: -3, sourceStatus: 'closed_temporarily' }),
    place('Visited cafe', { category: 'Cafés', latitude: 40.001, longitude: -3, visitStatus: 'visited' }),
    place('Museum', { category: 'Museums & Art', latitude: 40.006, longitude: -3 }),
    place('Shop', { category: 'Shopping', latitude: 40.004, longitude: -3, lists: ['a','b','c'] }),
    place('Missing coordinates', { category: 'Cafés' }),
  ]);
  const chosen = discoveryPair(entries, 'food', [entries[0].place.id]);
  assert.equal(chosen.first.place.name, 'Restaurant');
  assert.equal(chosen.second.place.name, 'Second best');
  assert.ok(chosen.distance > 0.3 && chosen.distance < 0.4);
  assert.equal(discoveryPair(entries, 'explore').second.place.name, 'Nearest');
  assert.equal(discoveryPair(entries, 'coffee', [entries[5].place.id]).first.place.name, 'Nearest');
  assert.equal(discoveryPair(entries, 'all', [entries[10].place.id, entries[9].place.id]).first.place.name, 'Museum');
  assert.equal(discoveryPair(entries.slice(0, 1), 'all'), null);
  assert.equal(discoveryPair(entries.slice(1, 4), 'all'), null);
  assert.equal(discoveryPair(entries.slice(0, 4), 'food'), null);
  assert.equal(discoveryPair(entries, 'all', [], entries[0].place.id).first.place.name, 'Restaurant');
  assert.equal(discoveryPair(entries, 'all', [], entries[7].place.id), null);
  assert.equal(discoveryPair(entries, 'all', [], entries[8].place.id).first.place.name, 'Visited cafe');
});

test('archive statistics use source save dates and keep missing or future dates out of the windows', () => {
  const summary = discoveryStats(catalog([
    place('Recent', { savedAt: now - day, category: 'Food', visitStatus: 'visited' }),
    place('Previous', { savedAt: now - 31 * day, category: 'Food' }),
    place('Older', { savedAt: now - 90 * day, category: 'Coffee' }),
    place('No date', { addedAt: now - day, category: 'Art' }),
    place('Future', { savedAt: now + day, category: 'Walks' }),
    place('In between', { savedAt: now - 70 * day }),
  ]), now);
  assert.deepEqual(summary, {
    total: 6, recent: 1, previous: 1, older: 1, unknown: 2, visited: 1,
    categories: [['Food', 2], ['Art', 1], ['Coffee', 1]],
  });
  assert.deepEqual(discoveryStats([], now), { total: 0, recent: 0, previous: 0, older: 0, unknown: 0, visited: 0, categories: [] });
});
