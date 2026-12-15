import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateGroups, mergeDuplicateGroup, mergeDuplicates, restoreDuplicates } from '../src/duplicates.mjs';
import { makePlace } from '../src/places.mjs';

const cid = id => `https://maps.google.com/?cid=${id}`;
const feature = (name, id) => `https://www.google.com/maps/place/${name}/data=!4m2!3m1!1s0x0:0x${id.toString(16)}`;
const names = group => group.places.map(place => place.name);

test('duplicate groups join records that share a Google identity and keep the richest record first', () => {
  const bare = makePlace({ name: 'Forno Rosso', mapsUrl: feature('Forno+Rosso', 123), lists: ['Pizza'] });
  const captured = makePlace({
    name: 'Forno Rosso Pizzeria', mapsUrl: cid(123), lists: ['Pizza'], rating: '4,7', reviewCount: '1.234', address: 'Calle 1',
  });
  const chainStart = makePlace({ name: 'Chain A', mapsUrl: cid(9) });
  const chainLink = makePlace({ name: 'Chain B', mapsUrl: cid(9), placeId: 'ChIJchain', address: 'Street', city: 'Madrid' });
  const chainEnd = makePlace({ name: 'Chain C', placeId: 'ChIJchain' });
  const tied = makePlace({ name: 'Tie first', mapsUrl: cid(11) });
  const tiedToo = makePlace({ name: 'Tie second', mapsUrl: cid(11) });
  const lonely = makePlace({ name: 'Lonely', mapsUrl: cid(77) });
  const unlinked = makePlace({ name: 'Pin', latitude: 40, longitude: -3 });

  const groups = duplicateGroups([bare, chainStart, lonely, captured, chainLink, unlinked, chainEnd, tied, tiedToo]);
  assert.deepEqual(groups.map(names), [
    ['Forno Rosso Pizzeria', 'Forno Rosso'],
    ['Chain B', 'Chain A', 'Chain C'],
    ['Tie first', 'Tie second'],
  ]);
  assert.deepEqual(groups.map(group => group.conflict), ['', '', '']);
  assert.equal(groups[0].key, [bare.id, captured.id].sort().join('|'));
  assert.deepEqual(duplicateGroups([lonely, unlinked]), []);
});

test('duplicate groups flag identities and personal categories that disagree', () => {
  const left = makePlace({ name: 'Left', mapsUrl: cid(5), placeId: 'ChIJleft' });
  const right = makePlace({ name: 'Right', mapsUrl: cid(5), placeId: 'ChIJright' });
  const pizza = makePlace({ name: 'Pizza place', mapsUrl: cid(6), category: 'Pizza' });
  const dinner = makePlace({ name: 'Dinner place', mapsUrl: cid(6), category: 'Dinner' });
  const same = makePlace({ name: 'Same label', mapsUrl: cid(8), category: 'Pizza' });
  const sameToo = makePlace({ name: 'Same label again', mapsUrl: cid(8), category: 'pizza' });
  const groups = duplicateGroups([left, right, pizza, dinner, same, sameToo]);
  assert.deepEqual(groups.map(group => [group.conflict, group.categories]), [
    ['identity', []], ['category', ['Pizza', 'Dinner']], ['', ['Pizza']],
  ]);
});

test('merging a duplicate group keeps every list, note and personal edit', () => {
  const primary = makePlace({
    name: 'Luna Trattoria', mapsUrl: cid(1), rating: '4.7', reviewCount: '4321', lists: ['Pizza'], note: 'Book ahead',
    visitStatus: 'planned', categorySuggestionDismissed: true, personalTags: ['Dinner'], sourceNotes: [{ list: 'Pizza', text: 'Try the oven' }],
  });
  const second = makePlace({
    name: 'Luna Trattoria old', mapsUrl: cid(1), lists: ['Madrid'], note: ' Book ahead ', category: 'Italian', categoryNew: true,
    personalTags: ['Late'], sourceNotes: [{ list: 'Madrid', text: 'Near the park' }],
  });
  const third = makePlace({ name: 'Luna Trattoria copy', mapsUrl: cid(1), note: 'Ask for the terrace', visitStatus: 'visited' });
  const [group] = duplicateGroups([second, primary, third]);
  const merged = mergeDuplicateGroup(group);
  assert.equal(merged.id, primary.id);
  assert.equal(merged.name, 'Luna Trattoria');
  assert.equal(merged.rating, '4.7');
  assert.equal(merged.note, 'Book ahead\n\nAsk for the terrace');
  assert.equal(merged.category, 'Italian');
  assert.equal(merged.categoryNew, true);
  assert.equal(merged.categorySuggestionDismissed, undefined);
  assert.equal(merged.visitStatus, 'visited');
  assert.deepEqual(merged.lists, ['Pizza', 'Madrid']);
  assert.deepEqual(merged.personalTags, ['Dinner', 'Late']);
  assert.deepEqual(merged.sourceNotes.map(note => note.text), ['Try the oven', 'Near the park']);

  const seen = makePlace({ name: 'Seen', mapsUrl: cid(2), category: 'Pizza', rating: '4.5', reviewCount: '10', visitStatus: 'planned' });
  const fresh = makePlace({ name: 'Fresh', mapsUrl: cid(2), category: 'Pizza', categoryNew: true });
  const combined = mergeDuplicateGroup(duplicateGroups([fresh, seen])[0]);
  assert.equal(combined.categoryNew, undefined);
  assert.equal(combined.visitStatus, 'planned');
  assert.equal(combined.note, '');

  const plain = mergeDuplicateGroup(duplicateGroups([makePlace({ name: 'A', mapsUrl: cid(3) }), makePlace({ name: 'B', mapsUrl: cid(3) })])[0]);
  assert.equal(plain.category, '');
  assert.equal(plain.visitStatus, undefined);
});

test('merging selected duplicates removes the extra records and can be undone while nothing changed', () => {
  const first = makePlace({ name: 'First', mapsUrl: cid(1), rating: '4.1', reviewCount: '9' });
  const firstCopy = makePlace({ name: 'First copy', mapsUrl: cid(1) });
  const second = makePlace({ name: 'Second', mapsUrl: cid(2), rating: '4.2', reviewCount: '8' });
  const secondCopy = makePlace({ name: 'Second copy', mapsUrl: cid(2) });
  const clash = makePlace({ name: 'Clash', mapsUrl: cid(3), placeId: 'ChIJa' });
  const clashCopy = makePlace({ name: 'Clash copy', mapsUrl: cid(3), placeId: 'ChIJb' });
  const other = makePlace({ name: 'Other' });
  const vault = { places: [first, firstCopy, other, second, secondCopy, clash, clashCopy], categories: ['Kept'] };
  const groups = duplicateGroups(vault.places);
  const result = mergeDuplicates(vault, new Set(groups.map(group => group.key)));
  assert.deepEqual(result.vault.places.map(place => place.name), ['First', 'Other', 'Second', 'Clash', 'Clash copy']);
  assert.deepEqual(result.vault.categories, ['Kept']);
  assert.deepEqual(result.groups.map(group => [group.id, group.before.map(place => place.name)]), [
    [first.id, ['First', 'First copy']], [second.id, ['Second', 'Second copy']],
  ]);
  assert.equal(mergeDuplicates(vault, new Set([groups[1].key])).groups.length, 1);

  const byId = new Map(result.vault.places.map(place => [place.id, place]));
  const undo = result.groups.map(group => ({ before: group.before, merged: byId.get(group.id) }));
  const restored = restoreDuplicates(result.vault, undo);
  assert.equal(restored.restored, 2);
  assert.deepEqual(restored.vault.places.map(place => place.name), ['First', 'First copy', 'Other', 'Second', 'Second copy', 'Clash', 'Clash copy']);

  const edited = { ...result.vault, places: result.vault.places.map(place => place.id === first.id ? { ...place, note: 'Edited' } : place) };
  assert.equal(restoreDuplicates(edited, undo).restored, 1);
  const deleted = { ...result.vault, places: result.vault.places.filter(place => place.id !== second.id) };
  assert.equal(restoreDuplicates(deleted, undo).restored, 1);
  const returned = { ...result.vault, places: [...result.vault.places, firstCopy] };
  const partly = restoreDuplicates(returned, undo);
  assert.equal(partly.restored, 1);
  assert.equal(partly.vault.places.filter(place => place.id === firstCopy.id).length, 1);
});
