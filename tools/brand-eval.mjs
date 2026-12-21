import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fold } from '../src/places.mjs';
import { evaluateCategories } from './category-eval.mjs';

// External reference labels come only from the NSI file path. Never expose the
// path, cuisine, brand metadata or the rest of the sample to the predictor.
const brandKinds = {
  cafes: ['amenity/cafe'], restaurants: ['amenity/restaurant', 'amenity/fast_food'],
  bakeries: ['shop/bakery', 'shop/pastry', 'shop/confectionery', 'amenity/ice_cream'],
  bars: ['amenity/bar', 'amenity/pub'], culture: ['amenity/cinema'], health: ['amenity/pharmacy'],
  transport: ['amenity/fuel'], shopping: ['shop/books', 'shop/supermarket', 'shop/mall'],
  stays: ['tourism/hotel'], wellness: ['leisure/fitness_centre'],
};

export async function brandBenchmark(read) {
  const names = new Map();
  for (const [kind, paths] of Object.entries(brandKinds)) {
    for (const path of paths) {
      for (const { tags } of (await read(path)).items) {
        const name = tags?.name?.trim();
        if (!name) continue;
        const key = fold(name);
        if (!names.has(key)) names.set(key, { name, kinds: new Set() });
        names.get(key).kinds.add(kind);
      }
    }
  }
  const cases = [...names.values()].filter(row => row.kinds.size === 1).map(row => [row.name, [], [...row.kinds][0]]);
  const { total, precision, coverage, wrong, missed } = evaluateCategories(cases);
  return { total, ambiguous: names.size - total, correct: total - wrong.length - missed.length,
    wrong: wrong.length, abstained: missed.length, precision, coverage };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await brandBenchmark(async path =>
    JSON.parse(await readFile(resolve(process.argv[2], 'data/brands', path + '.json'), 'utf8')))));
}
