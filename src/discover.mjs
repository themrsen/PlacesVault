import { googleTypeRule, sourceCategoryRule } from './categorize.mjs';
import { placeCity, placeCountry } from './location.mjs';
import { distanceInKilometers, fold, hasCoordinates, ratingValue } from './places.mjs';

const discoveryDay = 86400000;
const coffeeKinds = new Set(['cafes', 'bakeries']);
const exploreKinds = new Set(['hiking', 'nature', 'beaches', 'viewpoints', 'museums', 'history']);
const discoveryInterests = new Map([
  ['all', null], ['food', new Set(['restaurants'])], ['coffee', coffeeKinds], ['explore', exploreKinds],
]);
const unavailablePlaces = new Set(['removed', 'closed_permanently', 'closed_temporarily']);

export const availableForDiscovery = place => !unavailablePlaces.has(place.sourceStatus) && place.visitStatus !== 'visited';

export function discoveryCatalog(places) {
  const areas = new Map();
  const entries = places.map(place => {
    const city = placeCity(place);
    const country = placeCountry(place);
    const area = JSON.stringify([fold(city), fold(country)]);
    const group = areas.get(area) || { key: area, city, country, count: 0, available: 0 };
    group.count += 1;
    group.available += Number(availableForDiscovery(place));
    areas.set(area, group);
    const rule = sourceCategoryRule(place.category) || googleTypeRule(place.sourceCategory);
    return { place, area, city, country, kind: rule?.key || '' };
  });
  return { entries, areas: [...areas.values()].sort((a, b) => b.available - a.available || b.count - a.count) };
}

export function discoveryCandidates(entries, interest) {
  const kinds = discoveryInterests.get(interest);
  return entries.filter(entry => availableForDiscovery(entry.place) && (!kinds || kinds.has(entry.kind)));
}

function savedBefore(place, now, days) {
  return Number.isFinite(place.savedAt) && place.savedAt > 0 && place.savedAt <= now - days * discoveryDay;
}

// Personal signals come from the archive itself. A plan or several list memberships is stronger evidence
// of interest than the number of reviews a business has received.
function rankedDiscovery(entries) {
  const frequency = new Map();
  for (const { kind } of entries) frequency.set(kind, (frequency.get(kind) || 0) + 1);
  const score = ({ place, kind }) => Number(place.visitStatus === 'planned') * 6 +
    Math.min(place.lists.length, 3) * 2 + (kind ? frequency.get(kind) / entries.length : 0) * 3 +
    (ratingValue(place.rating) ?? 3) / 5;
  return [...entries].sort((a, b) => score(b) - score(a) || a.place.name.localeCompare(b.place.name));
}

// A batch contains distinct records. The oldest known save gets its own choice when possible.
// The caller keeps the set of already shown IDs, so rendering or advancing never duplicates a choice.
export function discoveryChoices(candidates, seen, now = Date.now(), random = Math.random) {
  const unseen = candidates.filter(({ place }) => !seen.has(place.id));
  const needed = Math.min(3, candidates.length) - unseen.length;
  const recentOrder = new Map([...seen].map((id, index) => [id, index]));
  const repeated = needed > 0 ? candidates.filter(({ place }) => seen.has(place.id))
    .sort((a, b) => recentOrder.get(a.place.id) - recentOrder.get(b.place.id)).slice(0, needed) : [];
  const pool = rankedDiscovery([...unseen, ...repeated]);
  if (!pool.length) return [];
  const oldest = pool.filter(({ place }) => savedBefore(place, now, 90))
    .sort((a, b) => a.place.savedAt - b.place.savedAt)[0];
  if (pool.length === 1 && oldest) return [{ entry: oldest, role: 'rediscover' }];
  const favorite = pool.find(entry => entry !== oldest);
  const choices = [{ entry: favorite, role: 'favorite' }];
  const rest = pool.filter(entry => entry !== favorite);
  if (!rest.length) return choices;
  const second = oldest || rest[0];
  choices.push({ entry: second, role: oldest ? 'rediscover' : 'another' });
  const others = rest.filter(entry => entry !== second);
  if (others.length) choices.push({ entry: others[Math.floor(random() * others.length)], role: 'surprise' });
  return choices;
}

// Keep the comparison local, use the actual recorded positions and avoid pairing a pin with itself.
// A latitude-sorted index limits the search to a strip less than a kilometre wide.
function closestCompanion(anchor, companions) {
  if (!companions.length) return null;
  const latitude = anchor.place.latitude;
  const reach = 0.008;
  let low = 0;
  let high = companions.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (companions[middle].place.latitude < latitude - reach) low = middle + 1;
    else high = middle;
  }
  let match = null;
  for (let index = low; index < companions.length; index += 1) {
    const other = companions[index];
    if (other.place.latitude > latitude + reach) break;
    const distance = distanceInKilometers(anchor.place, other.place);
    if (distance < 0.03 || distance > 0.8 || (match && distance >= match.distance)) continue;
    match = { first: anchor, second: other, distance };
  }
  return match;
}

export function discoveryPair(entries, interest, preferred = [], originId = '') {
  const located = entries.filter(({ place }) => hasCoordinates(place) &&
    (availableForDiscovery(place) || (place.id === originId && !unavailablePlaces.has(place.sourceStatus))));
  const coffee = located.filter(({ kind }) => coffeeKinds.has(kind)).sort((a, b) => a.place.latitude - b.place.latitude);
  const outings = located.filter(({ kind }) => kind === 'restaurants' || exploreKinds.has(kind))
    .sort((a, b) => a.place.latitude - b.place.latitude);
  if (!coffee.length || !outings.length) return null;
  const order = new Map(preferred.map((id, index) => [id, index]));
  const anchors = originId ? located.filter(({ place }) => place.id === originId) : rankedDiscovery(discoveryCandidates(located, interest))
    .sort((a, b) => (order.get(a.place.id) ?? preferred.length) - (order.get(b.place.id) ?? preferred.length));
  for (const anchor of anchors) {
    const companions = coffeeKinds.has(anchor.kind) ? outings :
      anchor.kind === 'restaurants' || exploreKinds.has(anchor.kind) ? coffee : [];
    const pair = closestCompanion(anchor, companions);
    if (pair) return pair;
  }
  return null;
}

// Import time does not describe when a person saved a place. Keep unknown dates out of both windows.
export function discoveryStats(entries, now = Date.now()) {
  const categories = new Map();
  let recent = 0;
  let previous = 0;
  let older = 0;
  let unknown = 0;
  let visited = 0;
  for (const { place } of entries) {
    visited += Number(place.visitStatus === 'visited');
    if (!savedBefore(place, now, 0)) unknown += 1;
    else if (!savedBefore(place, now, 30)) recent += 1;
    else if (!savedBefore(place, now, 60)) previous += 1;
    if (savedBefore(place, now, 90)) older += 1;
    if (place.category) categories.set(place.category, (categories.get(place.category) || 0) + 1);
  }
  return { total: entries.length, recent, previous, older, unknown, visited,
    categories: [...categories].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3) };
}
