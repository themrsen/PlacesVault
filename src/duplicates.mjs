import { compatiblePlaceKeys, directMapLink, googlePlaceKeys, hasCoordinates, mergePlace, ratingValue, reviewCountValue, uniqueLabels } from './places.mjs';

const hasGoogleMetrics = place => ratingValue(place.rating) !== null && reviewCountValue(place.reviewCount) !== null;
const detailCount = place => [place.sourceCategory, place.address, hasCoordinates(place), directMapLink(place), place.photoUrl]
  .filter(Boolean).length;
// The record with the fullest Google details stays; the others are folded into it.
const detailOrder = (left, right) => hasGoogleMetrics(right) - hasGoogleMetrics(left) || detailCount(right) - detailCount(left);

function duplicateGroup(members, keysById) {
  const places = [...members].sort(detailOrder);
  const categories = uniqueLabels(places.map(place => place.category));
  const clash = places.some((left, index) => places.slice(index + 1)
    .some(right => !compatiblePlaceKeys(keysById.get(left.id), keysById.get(right.id))));
  const conflict = clash ? 'identity' : categories.length > 1 ? 'category' : '';
  return { key: places.map(place => place.id).sort().join('|'), places, categories, conflict };
}

// Groups records that point at the same Google place, so imports that missed a match can be repaired.
export function duplicateGroups(places) {
  const keysById = new Map(places.map(place => [place.id, googlePlaceKeys(place)]));
  const parent = new Map(places.map(place => [place.id, place.id]));
  const root = id => {
    while (parent.get(id) !== id) id = parent.get(id);
    return id;
  };
  const owners = new Map();
  for (const place of places) {
    for (const key of keysById.get(place.id)) {
      if (!owners.has(key)) owners.set(key, place.id);
      else parent.set(root(place.id), root(owners.get(key)));
    }
  }
  const members = new Map();
  for (const place of places) {
    const id = root(place.id);
    members.set(id, [...(members.get(id) || []), place]);
  }
  return [...members.values()].filter(group => group.length > 1).map(group => duplicateGroup(group, keysById));
}

export function mergeDuplicateGroup({ places }) {
  const [primary, ...others] = places;
  const merged = others.reduce((place, other) => mergePlace(place, other), primary);
  merged.note = [...new Set(places.map(place => place.note.trim()).filter(Boolean))].join('\n\n');
  const categorized = places.filter(place => place.category);
  if (categorized.length) {
    merged.category = categorized[0].category;
    delete merged.categorySuggestionDismissed;
    if (categorized.every(place => place.categoryNew)) merged.categoryNew = true;
    else delete merged.categoryNew;
  }
  if (places.some(place => place.visitStatus === 'visited')) merged.visitStatus = 'visited';
  const added = places.map(place => place.addedAt).filter(Boolean);
  if (added.length) merged.addedAt = Math.min(...added);
  return merged;
}

export function mergeDuplicates(vault, selectedKeys) {
  const groups = duplicateGroups(vault.places).filter(group => !group.conflict && selectedKeys.has(group.key));
  const merged = new Map();
  const removed = new Set();
  for (const group of groups) {
    merged.set(group.places[0].id, mergeDuplicateGroup(group));
    for (const place of group.places.slice(1)) removed.add(place.id);
  }
  return {
    vault: { ...vault, places: vault.places.filter(place => !removed.has(place.id)).map(place => merged.get(place.id) || place) },
    groups: groups.map(group => ({ id: group.places[0].id, before: group.places })),
  };
}

// Restores each group only while its merged record is exactly as the merge left it.
export function restoreDuplicates(vault, groups) {
  let places = vault.places;
  let restored = 0;
  for (const { before, merged } of groups) {
    const current = places.find(place => place.id === merged.id);
    const taken = before.slice(1).some(place => places.some(item => item.id === place.id));
    if (!current || taken || JSON.stringify(current) !== JSON.stringify(merged)) continue;
    places = places.flatMap(place => place.id === merged.id ? before : [place]);
    restored += 1;
  }
  return { vault: { ...vault, places }, restored };
}
