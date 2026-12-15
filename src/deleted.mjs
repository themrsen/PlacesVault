import { deletedLimit, deletedMatcher, deletedPlaces, fold, mergeImport } from './places.mjs';
import { setManualCategory } from './categorize.mjs';

// Removes places from the archive and remembers them, so a later import of the same Google list leaves them out.
export function deletePlaces(vault, ids, now = Date.now()) {
  const removed = vault.places.filter(place => ids.has(place.id));
  const removedIds = new Set(removed.map(place => place.id));
  const kept = deletedPlaces(vault).filter(place => !removedIds.has(place.id));
  return {
    vault: {
      ...vault,
      places: vault.places.filter(place => !ids.has(place.id)),
      deleted: [...kept, ...removed.map(place => ({ ...place, deletedAt: now }))].slice(-deletedLimit),
    },
    removed,
  };
}

// Brings places back as they were and forgets that they were deleted. A category deleted in the meantime is not
// recreated: the place comes back without it and the automatic categories leave it alone.
export function restorePlaces(vault, places) {
  const present = new Set(vault.places.map(place => place.id));
  const ids = new Set(places.map(place => place.id));
  const restored = places.filter(place => !present.has(place.id)).map(({ deletedAt, ...place }) => {
    const category = vault.categories.find(name => fold(name) === fold(place.category)) || '';
    return !category && place.category ? setManualCategory(place, '') : { ...place, category };
  });
  // A restored place keeps its original add date, or none for places saved before dates were recorded.
  const { places: merged, categories } = mergeImport(vault, restored, [], { now: null });
  return { ...vault, places: merged, categories, deleted: deletedPlaces(vault).filter(place => !ids.has(place.id)) };
}

export function restoreDeleted(vault, ids) {
  return restorePlaces(vault, deletedPlaces(vault).filter(place => ids.includes(place.id)));
}

// Adding a place by hand is a clear wish to keep it, so any memory of deleting it goes.
export function forgetDeletion(vault, place) {
  const match = deletedMatcher(deletedPlaces(vault))(place);
  return match ? deletedPlaces(vault).filter(item => item.id !== match.id) : deletedPlaces(vault);
}
