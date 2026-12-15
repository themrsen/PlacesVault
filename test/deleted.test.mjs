import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupContent, replaceWithBackup } from '../src/backup.mjs';
import { deletePlaces, forgetDeletion, restoreDeleted, restorePlaces } from '../src/deleted.mjs';
import { deletedLimit, deletedPlaces, makePlace, mergeImport, parseJson, readDeleted } from '../src/places.mjs';
import { planCapturedPlaces, planTakeout } from '../src/takeout.mjs';

const map = id => `https://maps.google.com/?cid=${id}`;
const cafe = makePlace({ name: 'Luna', mapsUrl: map(1), category: 'Kafeler', note: 'Sabah', addedAt: 50 });
const park = makePlace({ name: 'Garden', mapsUrl: map(2) });
const vault = { places: [cafe, park], categories: ['Kafeler'] };

test('a deleted place stays out of later imports and comes back only when restored', () => {
  const { vault: after, removed } = deletePlaces(vault, new Set([cafe.id]), 1000);
  assert.deepEqual(removed, [cafe]);
  assert.deepEqual(after.places, [park]);
  assert.deepEqual(after.categories, ['Kafeler']);
  assert.deepEqual(after.deleted, [{ ...cafe, deletedAt: 1000 }]);
  assert.deepEqual(deletePlaces(after, new Set([cafe.id]), 2000).vault.deleted, after.deleted, 'Deleting again changes nothing');

  const again = makePlace({ name: 'Luna Café', mapsUrl: map(1) });
  const fresh = makePlace({ name: 'Pier', mapsUrl: map(3) });
  const merged = mergeImport(after, [again, fresh], [], { deleted: deletedPlaces(after) });
  assert.equal(merged.added, 1);
  assert.deepEqual(merged.forgotten, [cafe.id]);
  assert.equal(mergeImport(after, [again], []).added, 1, 'Only imports consult the deleted places');
  const captured = planCapturedPlaces(after, [again, fresh]);
  assert.deepEqual(captured.forgotten, [cafe.id]);
  assert.equal(captured.summary.added, 1);
  const file = planTakeout(after, { places: [again], categories: [], takeout: { places: [], reviews: [] } });
  assert.deepEqual(file.forgotten, [cafe.id]);

  // A place still in the archive is refreshed, even when a deleted copy shares its link.
  const copies = deletePlaces({ places: [cafe, { ...cafe, id: 'copy-0001' }], categories: [] }, new Set(['copy-0001']), 5).vault;
  const refreshed = planCapturedPlaces(copies, [makePlace({ name: 'Luna', mapsUrl: map(1), rating: '4.5' })]);
  assert.deepEqual(refreshed.forgotten, []);
  assert.equal(refreshed.vault.places[0].rating, '4.5');

  const restored = restoreDeleted(after, [cafe.id]);
  assert.deepEqual(restored.deleted, []);
  const back = restored.places.find(place => place.id === cafe.id);
  assert.deepEqual([back.name, back.category, back.note, back.addedAt, Object.hasOwn(back, 'deletedAt')], ['Luna', 'Kafeler', 'Sabah', 50, false]);
  const withoutCategory = restorePlaces({ ...after, categories: [] }, after.deleted).places.find(place => place.id === cafe.id);
  assert.equal(withoutCategory.category, '');
  assert.equal(withoutCategory.categorySuggestionDismissed, true);
  assert.equal(restorePlaces(vault, [cafe]).places.length, 2, 'A place already back is not doubled');

  assert.deepEqual(forgetDeletion(after, again), [], 'Adding the place by hand forgets the deletion');
  assert.deepEqual(forgetDeletion(after, park), after.deleted);
  assert.deepEqual(forgetDeletion({ places: [] }, park), []);
});

test('deleted places travel in backups, are checked when read and stay within a limit', () => {
  const { vault: after } = deletePlaces(vault, new Set([cafe.id]), 1000);
  const backup = parseJson(backupContent(after, 2000), 'PlacesVault.json');
  assert.deepEqual(backup.deleted, after.deleted);
  assert.deepEqual(replaceWithBackup({ places: [], categories: [] }, backup).deleted, after.deleted);
  assert.deepEqual(replaceWithBackup({ places: [], categories: [], deleted: after.deleted }, { ...backup, deleted: undefined }).deleted, []);
  assert.deepEqual(readDeleted('none'), []);
  assert.deepEqual(readDeleted([null, { name: 'No date' }, { ...cafe, deletedAt: 5 }, { ...cafe, deletedAt: 6 }]), [{ ...cafe, deletedAt: 5 }]);
  const many = Array.from({ length: deletedLimit + 1 }, (_, index) => ({ name: `Place ${index}`, id: `place-${String(index).padStart(5, '0')}`, deletedAt: 9 }));
  const kept = readDeleted(many);
  assert.equal(kept.length, deletedLimit);
  assert.equal(kept[0].name, 'Place 1');
  const full = { places: [park], categories: [], deleted: kept };
  const trimmed = deletePlaces(full, new Set([park.id]), 10).vault.deleted;
  assert.equal(trimmed.length, deletedLimit);
  assert.equal(trimmed.at(-1).id, park.id);
});
