import { msg } from './i18n.mjs';
import { compatiblePlaceKeys, deletedMatcher, deletedPlaces, directMapLink, emptyVault, fold, googlePlaceKeys, mergeImport, mergePlace, newId, uniqueLabels } from './places.mjs';

const listAliases = [
  ['Gitmek istediğim yerler', 'Want to go', 'Quiero ir'],
  ['Saved places', 'Default list(1)', 'Default list (1)', 'Kaydedilen yerler', 'Sitios guardados', 'Lugares guardados'],
  ['Favoriler', 'Favorites', 'Favorite places', 'Favoritos'],
  ['Yıldızlı yerler', 'Starred places', 'Lugares destacados', 'Sitios destacados'],
];
const canonicalLists = new Map(listAliases.flatMap(([label, ...variants]) => [label, ...variants].map(name => [fold(name), label])));
const canonicalList = list => fold(canonicalLists.get(fold(list)) || list);
const matchingName = name => fold(name).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
const lookupTitle = (list, name) => JSON.stringify([canonicalList(list), name]);

function placeNames(place) {
  const names = [matchingName(place.name)];
  for (const identity of place.identities) {
    // The Maps extension retains the displayed source name when a user renames a place.
    const sourceName = /^maps-row:[^|]+\|(.+)\|\d+$/.exec(identity)?.[1];
    if (sourceName) names.push(matchingName(sourceName));
  }
  return [...new Set(names)].filter(name => name && name !== 'adsiz yer' && name !== 'unnamed place');
}

function preciseKeys(place) {
  const keys = googlePlaceKeys(place);
  const name = matchingName(place.name);
  if (name && typeof place.latitude === 'number' && typeof place.longitude === 'number') {
    keys.push(`pin:${name}|${place.latitude.toFixed(5)}|${place.longitude.toFixed(5)}`);
  }
  if (name && place.address) keys.push(`address:${name}|${matchingName(place.address)}|${matchingName(place.city)}`);
  return keys;
}

const sourceRowKeys = place => place.identities.filter(key => /^(?:maps-row|takeout-row):/.test(key));

function placeIndex(places, keysFor) {
  const index = new Map();
  for (const place of places) {
    for (const key of new Set(keysFor(place))) {
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(place);
    }
  }
  return index;
}

function fromIndex(index, keys) {
  const matches = new Map();
  for (const key of keys) for (const place of index.get(key) || []) matches.set(place.id, place);
  return [...matches.values()];
}

function titleKeys(place) {
  return place.lists.flatMap(list => placeNames(place).map(name => lookupTitle(list, name)));
}

function prepareMatches(places, incoming, compareAcrossLists) {
  const existingPreciseKeys = new Map(places.map(place => [place.id, preciseKeys(place)]));
  const byIdentity = placeIndex(places, place => [...existingPreciseKeys.get(place.id), ...sourceRowKeys(place)]);
  const byListTitle = placeIndex(places, titleKeys);
  const byName = placeIndex(places, placeNames);
  const incomingByListTitle = placeIndex(incoming, titleKeys);

  const matches = incoming.map(place => {
    const keys = preciseKeys(place);
    const compatible = options => options.filter(candidate => compatiblePlaceKeys(keys, existingPreciseKeys.get(candidate.id)));
    const exact = compatible(fromIndex(byIdentity, [...keys, ...sourceRowKeys(place)]));
    if (exact.length) return { place, candidates: exact, automatic: exact.length === 1 ? exact[0].id : null, priority: 2 };

    const titles = titleKeys(place);
    const sameList = compatible(fromIndex(byListTitle, titles));
    if (sameList.length) {
      const target = sameList[0];
      const uniqueInList = titles.some(title => incomingByListTitle.get(title)?.length === 1 &&
        byListTitle.get(title)?.length === 1 && byListTitle.get(title)[0].id === target.id);
      const missingIdentity = !keys.length || !existingPreciseKeys.get(target.id).length;
      return { place, candidates: sameList, automatic: sameList.length === 1 && uniqueInList && missingIdentity ? target.id : null, priority: 1 };
    }
    const sameName = compareAcrossLists ? compatible(fromIndex(byName, placeNames(place))) : [];
    return { place, candidates: sameName, automatic: null, priority: 0 };
  });

  const claims = new Map();
  for (const match of matches) {
    if (!match.automatic) continue;
    if (!claims.has(match.automatic)) claims.set(match.automatic, []);
    claims.get(match.automatic).push(match);
  }
  for (const candidates of claims.values()) {
    if (candidates.length === 1) continue;
    const direct = candidates.filter(match => match.priority === 2);
    for (const match of candidates) if (direct.length !== 1 || match !== direct[0]) match.automatic = null;
  }
  return matches;
}

function assignManualChoices(matches, decisions, occupied) {
  const claims = new Map();
  for (const match of matches) {
    if (match.automatic) continue;
    const target = decisions.get(match.place.id);
    if (!target || occupied.has(target) || !match.candidates.some(candidate => candidate.id === target)) continue;
    if (!claims.has(target)) claims.set(target, []);
    claims.get(target).push(match.place.id);
  }
  return new Map([...claims].filter(([, owners]) => owners.length === 1).map(([target, [owner]]) => [target, owner]));
}

function useArchiveListNames(place, target, listNames) {
  const targetLists = new Map((target?.lists || []).map(list => [canonicalList(list), list]));
  return {
    ...place,
    lists: uniqueLabels(place.lists.map(list => targetLists.get(canonicalList(list)) || listNames.get(canonicalList(list)))),
  };
}

function addReviewDetails(places, reviews, observed) {
  const byIdentity = placeIndex([...places.values()], googlePlaceKeys);
  for (const review of reviews) {
    const keys = googlePlaceKeys(review);
    const candidates = fromIndex(byIdentity, keys).filter(place => compatiblePlaceKeys(keys, googlePlaceKeys(place)));
    if (candidates.length !== 1) continue;
    const current = places.get(candidates[0].id);
    places.set(current.id, mergePlace(current, review));
    observed.add(current.id);
  }
}

function compareArchives(previous, current) {
  const oldPlaces = new Map(previous.map(place => [place.id, place]));
  const summary = { added: 0, updated: 0, links: 0, coordinates: 0, addresses: 0, reviews: 0 };
  for (const place of current) {
    const old = oldPlaces.get(place.id);
    if (place.myReview && !old?.myReview) summary.reviews += 1;
    if (!old) {
      summary.added += 1;
      continue;
    }
    if (JSON.stringify(place) !== JSON.stringify(old)) summary.updated += 1;
    if (!directMapLink(old) && directMapLink(place)) summary.links += 1;
    if (old.latitude === null && place.latitude !== null) summary.coordinates += 1;
    if (!old.address && place.address) summary.addresses += 1;
  }
  return summary;
}

export function planTakeout(vault, batch, { decisions = new Map(), includeReviews = true, refreshGoogleDetails = false, compareAcrossLists = true } = {}) {
  // An import never brings back a place the person deleted; the receipt says how many were left out.
  const deleted = deletedPlaces(vault);
  const wasDeleted = deletedMatcher(deleted);
  const baseline = mergeImport(vault, batch.places, batch.categories, { deleted });
  const forgotten = new Set(baseline.forgotten);
  const { places: takeoutPlaces, reviews } = batch.takeout;
  const incoming = mergeImport(emptyVault(), takeoutPlaces, []).places;
  const matches = prepareMatches(baseline.places, incoming, compareAcrossLists);
  const places = new Map(baseline.places.map(place => [place.id, place]));
  const used = new Set(matches.map(match => match.automatic).filter(Boolean));
  const manualChoices = assignManualChoices(matches, decisions, used);
  const listNames = new Map();
  for (const place of places.values()) for (const list of place.lists) {
    if (!listNames.has(canonicalList(list))) listNames.set(canonicalList(list), list);
  }
  // Aliases match the same list across languages. Use its saved spelling or the first incoming
  // name instead of exposing an internal matching key as the person's list name.
  for (const place of incoming) for (const list of place.lists) {
    const key = canonicalList(list);
    if (!listNames.has(key)) listNames.set(key, /^default list ?\(1\)$/i.test(list) ? msg('Kaydedilen yerler') : list);
  }
  const choices = [];
  const { observed } = baseline;
  let pending = 0;
  let matched = 0;
  for (const { place, candidates, automatic, priority } of matches) {
    let target = places.get(automatic);
    if (!target && candidates.length) {
      const available = candidates.filter(candidate => !used.has(candidate.id) &&
        (!manualChoices.has(candidate.id) || manualChoices.get(candidate.id) === place.id));
      const decision = decisions.get(place.id);
      const chosen = available.find(candidate => candidate.id === decision && manualChoices.get(candidate.id) === place.id);
      const allowNew = priority !== 2;
      const addNew = allowNew && decision === 'new';
      choices.push({ place, candidates: available, allowNew, decision: chosen?.id || (addNew ? 'new' : '') });
      if (chosen) {
        target = places.get(chosen.id);
      } else if (!addNew) {
        pending += 1;
        continue;
      }
    }
    const labeled = useArchiveListNames(place, target, listNames);
    if (target) {
      places.set(target.id, mergePlace(target, labeled, { refreshGoogleDetails }));
      observed.add(target.id);
      matched += 1;
    } else {
      const tombstone = wasDeleted(labeled);
      if (tombstone) {
        forgotten.add(tombstone.id);
        continue;
      }
      const id = places.has(labeled.id) ? newId() : labeled.id;
      places.set(id, { ...labeled, id });
      observed.add(id);
    }
  }
  if (includeReviews) addReviewDetails(places, reviews, observed);
  // Categories are proposed afterwards, in the Kategorilere ayır preview, never written by the import itself.
  const planned = [...places.values()];
  return {
    vault: { places: planned, categories: uniqueLabels([...baseline.categories, ...planned.map(place => place.category)]) },
    summary: compareArchives(vault.places, planned),
    choices, pending, matched: matched + baseline.merged, observed, forgotten: [...forgotten],
    duplicates: takeoutPlaces.length - incoming.length,
  };
}

export function planCapturedPlaces(vault, places) {
  return planTakeout(vault, { places: [], categories: [], takeout: { places, reviews: [] } }, { refreshGoogleDetails: true, compareAcrossLists: false });
}
