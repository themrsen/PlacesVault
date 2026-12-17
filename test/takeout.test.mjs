import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFiles } from '../src/files.mjs';
import { emptyVault, makePlace } from '../src/places.mjs';
import { planCapturedPlaces, planTakeout } from '../src/takeout.mjs';

const batchWith = (places, reviews = []) => ({ places: [], categories: [], takeout: { places, reviews } });
const maps = cid => `https://maps.google.com/?cid=${cid}`;

test('adds a Takeout link to the unique place in the same list and preserves personal fields', () => {
  const place = makePlace({
    name: 'Kişisel ad', lists: ['Gitmek istediğim yerler'], category: 'Favori', note: 'Kişisel not',
    rating: '4,7', sourceCategory: 'Kitapçı', identities: ['maps-row:one|original name|1'],
  });
  const incoming = makePlace({ name: 'Original name', lists: ['Want to go'], mapsUrl: maps(42) });
  const plan = planTakeout({ places: [place], categories: ['Favori'] }, batchWith([incoming]));
  const [updated] = plan.vault.places;
  assert.equal(plan.summary.added, 0);
  assert.equal(plan.summary.links, 1);
  assert.equal(updated.id, place.id);
  assert.equal(updated.name, 'Kişisel ad');
  assert.equal(updated.note, 'Kişisel not');
  assert.equal(updated.category, 'Favori');
  assert.equal(updated.rating, '4.7');
  assert.equal(updated.sourceCategory, 'Kitapçı');
  assert.deepEqual(updated.lists, ['Gitmek istediğim yerler']);
  assert.equal(planTakeout(plan.vault, batchWith([incoming])).summary.updated, 0);
});

test('requires a decision for homonyms and keeps exact identities separate', () => {
  const old = makePlace({ name: 'Cafe', lists: ['Saved places'] });
  const one = makePlace({ name: 'Cafe', mapsUrl: maps(12), lists: ['Default list(1)'] });
  const two = makePlace({ name: 'Cafe', mapsUrl: maps(13), lists: ['Default list(1)'] });
  const batch = batchWith([one, two]);
  const start = { ...emptyVault(), places: [old] };
  const preview = planTakeout(start, batch);
  assert.equal(preview.pending, 2);
  assert.equal(preview.observed.size, 0);
  assert.equal(preview.summary.added, 0);
  assert.equal(preview.vault.places[0].mapsUrl, '');
  const conflict = planTakeout(start, batch, { decisions: new Map([[one.id, old.id], [two.id, old.id]]) });
  assert.equal(conflict.pending, 2);
  const chosen = planTakeout(start, batch, { decisions: new Map([[one.id, old.id]]) });
  assert.equal(chosen.pending, 1);
  assert.deepEqual([...chosen.observed], [old.id]);
  assert.equal(chosen.vault.places[0].mapsUrl, maps(12));
  assert.equal(chosen.choices.find(choice => choice.place.id === two.id).candidates.length, 0);
  const repeated = planTakeout(chosen.vault, batch);
  assert.equal(repeated.vault.places.length, 2);
  assert.equal(repeated.vault.places[0].id, old.id);
  assert.equal(repeated.vault.places[1].mapsUrl, maps(13));
});

test('reads Takeout review data separately and enriches only an exact Google match', async () => {
  const review = (cid, rating) => ({
    type: 'Feature', geometry: { type: 'Point', coordinates: [-3.6, 40.1] },
    properties: {
      google_maps_url: maps(cid), location: { name: 'Same title', address: 'Example address', country_code: 'ES' },
      five_star_rating_published: rating, review_text_published: 'Kendi yorumum', date: '2025-01-02T00:00:00Z',
    },
  });
  const file = new File([JSON.stringify({ type: 'FeatureCollection', features: [review(42, 3), review(43, 4)] })], 'Reviews.json');
  const batch = await readFiles([file]);
  assert.equal(batch.places.length, 0);
  assert.equal(batch.takeout.reviews.length, 2);
  const place = makePlace({ name: 'Same title', mapsUrl: 'https://www.google.com/maps/place/Same/data=!1s0x1:0x2a', rating: '4.9' });
  const vault = { ...emptyVault(), places: [place] };
  const plan = planTakeout(vault, batch);
  assert.equal(plan.vault.places.length, 1);
  assert.deepEqual([...plan.observed], [place.id]);
  assert.equal(plan.summary.reviews, 1);
  assert.equal(plan.summary.coordinates, 1);
  assert.equal(plan.vault.places[0].rating, '4.9');
  assert.deepEqual(plan.vault.places[0].myReview, { rating: 3, text: 'Kendi yorumum', date: '2025-01-02T00:00:00Z' });
  assert.equal(plan.vault.places[0].published, '');
  assert.equal(planTakeout(vault, batch, { includeReviews: false }).summary.updated, 0);
});

test('the extension can refresh a Takeout place without creating a copy', () => {
  const prior = makePlace({ name: 'Cafe', mapsUrl: maps(42), lists: ['Want to go'], note: 'Kişisel not' });
  const captured = makePlace({ name: 'Cafe', lists: ['Gitmek istediğim yerler'], identities: ['maps-row:one|cafe|1'], rating: '4,3' });
  const first = planCapturedPlaces({ ...emptyVault(), places: [prior] }, [captured]);
  assert.equal(first.summary.added, 0);
  assert.equal(first.vault.places[0].id, prior.id);
  assert.equal(first.vault.places[0].rating, '4.3');
  assert.equal(first.vault.places[0].note, 'Kişisel not');
  assert.equal(planCapturedPlaces(first.vault, [captured]).summary.updated, 0);
  const withCompleteRating = { ...captured, rating: '4.8', reviewCount: '2821' };
  const second = planCapturedPlaces(first.vault, [withCompleteRating]);
  const third = planCapturedPlaces(second.vault, [captured]);
  assert.equal(third.vault.places[0].rating, '4.8');
  assert.equal(third.vault.places[0].reviewCount, '2821');
});

test('a live Maps URL matches the saved place rather than its surrounding map context', () => {
  const lists = ['Saved places'];
  const target = makePlace({ name: 'Cafe', lists, mapsUrl: maps(42), note: 'Keep my note' });
  const context = makePlace({ name: 'Cafe', lists, mapsUrl: maps(99), note: 'Different branch' });
  const captured = makePlace({
    name: 'Cafe Madrid', lists, rating: '4,8', reviewCount: '2.821', identities: ['cid:99'],
    mapsUrl: 'https://www.google.com/maps/place/Cafe/@40,-3,13z/data=!3m1!5s0x1:0x63!4m6!3m5!1s0x2:0x2a!8m2!3d40.4!4d-3.7',
  });
  const plan = planCapturedPlaces({ ...emptyVault(), places: [target, context] }, [captured]);
  assert.equal(plan.summary.added, 0);
  assert.equal(plan.matched, 1);
  assert.equal(plan.pending, 0);
  const [updated, separate] = plan.vault.places;
  assert.equal(updated.id, target.id);
  assert.equal(updated.note, 'Keep my note');
  assert.equal(updated.reviewCount, '2821');
  assert.equal(updated.identities.includes('cid:99'), false);
  assert.deepEqual(separate, context);
});

test('homonyms without location evidence stay distinct and replay as the same source records', async () => {
  const contents = 'Title,URL,Note,Tags,Comment\nCafe,,First,,\nCafe,,Second,,\nCafe,,Second,,';
  const read = () => readFiles([new File([contents], 'Want to go.csv')]);
  const first = planTakeout(emptyVault(), await read());
  assert.equal(first.summary.added, 3);
  const again = planTakeout(first.vault, await read());
  assert.equal(again.summary.added, 0);
  assert.equal(again.summary.updated, 0);
  assert.equal(again.pending, 0);
});

test('a legacy non-Maps URL can be replaced by a verified Maps link', () => {
  const old = { ...makePlace({ name: 'Cafe', lists: ['Want to go'] }), mapsUrl: 'https://example.org/' };
  const source = makePlace({ name: 'Cafe', lists: ['Want to go'], mapsUrl: maps(42) });
  const plan = planTakeout({ ...emptyVault(), places: [old] }, batchWith([source]));
  assert.equal(plan.summary.links, 1);
  assert.equal(plan.vault.places[0].mapsUrl, maps(42));
  assert.equal(plan.vault.places[0].website, 'https://example.org/');
});

test('a verified identity wins over a title match and competing exact claims stay pending', () => {
  const known = makePlace({ name: 'Cafe Madrid', lists: ['Weekend'], mapsUrl: maps(42), placeId: 'ChITest',
    identities: ['maps-row:one|cafe previous|1'] });
  const byLink = makePlace({ name: 'Cafe Madrid', mapsUrl: maps(42), lists: ['Weekend'] });
  const byTitle = makePlace({ name: 'Cafe Previous', lists: ['Weekend'] });
  const vault = { ...emptyVault(), places: [known] };
  const preferred = planTakeout(vault, batchWith([byLink, byTitle]));
  assert.equal(preferred.matched, 1);
  assert.equal(preferred.pending, 1);
  assert.equal(preferred.choices[0].place.id, byTitle.id);
  const byId = makePlace({ name: 'Cafe Madrileño', placeId: 'ChITest', lists: ['Weekend'] });
  const competing = planTakeout(vault, batchWith([byLink, byId]));
  assert.equal(competing.matched, 0);
  assert.equal(competing.pending, 2);
  assert.equal(competing.summary.added, 0);
  assert.equal(competing.choices.every(choice => !choice.allowNew), true);
});

test('address equality, an explicit new-place decision and an ID collision preserve separate records', () => {
  const prior = makePlace({ name: 'Library', address: 'Main Road 5', city: 'Madrid', lists: ['Study'] });
  const addressMatch = makePlace({ name: 'Library', address: 'Main Road 5', city: 'Madrid', lists: ['Weekend'] });
  const vault = { ...emptyVault(), places: [prior] };
  assert.equal(planTakeout(vault, batchWith([addressMatch])).matched, 1);
  const elsewhere = makePlace({ id: prior.id, name: 'Library', address: 'Main Road 11', lists: ['Study'] });
  const preview = planTakeout(vault, batchWith([elsewhere]));
  assert.equal(preview.pending, 1);
  const added = planTakeout(vault, batchWith([elsewhere]), { decisions: new Map([[elsewhere.id, 'new']]) });
  assert.equal(added.summary.added, 1);
  assert.equal(new Set(added.vault.places.map(place => place.id)).size, 2);
});

test('a Takeout row that matches two archived copies of the same place waits for a decision', () => {
  const first = makePlace({ name: 'Pizza Bar', lists: ['Napoli - Pizza'], mapsUrl: maps(77) });
  const copy = makePlace({ name: 'Pizza Bar', lists: ['Napoli - Pizza'], mapsUrl: maps(77) });
  const incoming = makePlace({ name: 'Pizza Bar', lists: ['Napoli - Pizza'], mapsUrl: maps(77), address: 'Calle 1' });
  const plan = planTakeout({ ...emptyVault(), places: [first, copy] }, batchWith([incoming]));
  assert.equal(plan.pending, 1);
  assert.equal(plan.matched, 0);
  assert.deepEqual(plan.choices[0].candidates.map(place => place.id), [first.id, copy.id]);
  assert.equal(plan.vault.places.every(place => !place.address), true);
});

test('list aliases match across languages without renaming the original list', () => {
  const cafe = makePlace({ name: 'Cafe', lists: ['Favorites', 'Want to go'], mapsUrl: maps(21) });
  const first = planCapturedPlaces(emptyVault(), [cafe]);
  assert.deepEqual(first.vault.places[0].lists, ['Favorites', 'Want to go']);
  const park = makePlace({ name: 'Park', mapsUrl: maps(22), lists: ['Favoriler', 'Default list(1)'] });
  const again = planTakeout(first.vault, batchWith([park]));
  assert.deepEqual(again.vault.places[1].lists, ['Favorites', 'Kaydedilen yerler']);
  const unknown = [23, 24].map(cid => makePlace({ mapsUrl: maps(cid), name: 'Unnamed place', lists: ['A'] }));
  const two = planTakeout({ ...emptyVault(), places: unknown.slice(0, 1) }, batchWith(unknown.slice(1)));
  assert.equal(two.vault.places.length, 2);
});
