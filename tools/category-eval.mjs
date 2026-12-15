import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makePlace } from '../src/places.mjs';
import { categoryPlan, sourceCategoryRule } from '../src/categorize.mjs';

const label = value => value ?? 'kategorisiz';

// The category the Kategorilere ayır preview proposes for a place, whether grouped or offered one by one.
export function proposedCategory(plan, id) {
  return [...plan.groups, ...plan.guesses].find(group => group.places.some(place => place.id === id))?.name || '';
}

// Runs each case through the same proposals that the Kategorilere ayır preview shows.
export function evaluateCategories(cases) {
  const results = cases.map(([name, lists, expected, sourceCategory = '']) => {
    const place = makePlace({ name, lists, sourceCategory });
    const category = proposedCategory(categoryPlan({ places: [place], categories: [] }), place.id);
    const actual = category ? sourceCategoryRule(category).key : null;
    const accepted = Array.isArray(expected) ? expected : [expected];
    return { name, lists, expected: accepted, actual, correct: accepted.includes(actual) };
  });
  const assigned = results.filter(result => result.actual !== null);
  const answerable = results.filter(result => !result.expected.includes(null));
  return {
    total: results.length,
    correct: results.filter(result => result.correct).length,
    // Of the categories it assigned, how many were right. A wrong category costs trust, so this matters most.
    precision: assigned.filter(result => result.correct).length / assigned.length,
    // Of the places that can be categorized from their name, lists or type, how many it categorized correctly.
    coverage: answerable.filter(result => result.correct).length / answerable.length,
    wrong: assigned.filter(result => !result.correct),
    missed: answerable.filter(result => result.actual === null),
  };
}

export function report(summary) {
  const percent = value => `%${(value * 100).toFixed(1)}`;
  const line = ({ name, lists, expected, actual }) =>
    `  ${name}${lists.length ? ` [${lists.join(', ')}]` : ''}: ${label(actual)} (beklenen: ${expected.map(label).join(' veya ')})`;
  return [
    `${summary.total} örnek, ${summary.correct} doğru`,
    `Kesinlik: ${percent(summary.precision)} (atanan kategorilerin doğru olanları)`,
    `Kapsam: ${percent(summary.coverage)} (kategorilenebilir yerlerin doğru kategorilenenleri)`,
    ...(summary.wrong.length ? ['Yanlış atananlar:', ...summary.wrong.map(line)] : []),
    ...(summary.missed.length ? ['Boş bırakılanlar:', ...summary.missed.map(line)] : []),
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { categoryCases } = await import('../test/fixtures/category-cases.mjs');
  console.log(report(evaluateCategories(categoryCases)));
}
