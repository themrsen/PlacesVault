import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { evaluateCategories, report } from '../tools/category-eval.mjs';
import { categoryCases } from './fixtures/category-cases.mjs';
import { holdoutCases } from './fixtures/category-holdout.mjs';

// Wrong categories cost more trust than empty ones, so precision has the stricter floor.
test('automatic categories stay precise and cover the places their names and lists describe', () => {
  const tuned = evaluateCategories(categoryCases);
  assert.equal(tuned.precision, 1, report(tuned));
  assert.equal(tuned.coverage, 1, report(tuned));
  const holdout = evaluateCategories(holdoutCases);
  assert.equal(holdout.precision, 1, report(holdout));
  assert.ok(holdout.coverage >= 0.95, report(holdout));
});

test('the report lists wrong and empty categories with what was expected', () => {
  const summary = evaluateCategories([
    ['Beach Bar Sol', [], 'beaches'],
    ['Mikla', ['Favoriler'], ['restaurants']],
    ['Kahve Evi', [], ['cafes', null]],
  ]);
  assert.equal(report(summary), [
    '3 örnek, 1 doğru',
    'Kesinlik: %50.0 (atanan kategorilerin doğru olanları)',
    'Kapsam: %0.0 (kategorilenebilir yerlerin doğru kategorilenenleri)',
    'Yanlış atananlar:',
    '  Beach Bar Sol: bars (beklenen: beaches)',
    'Boş bırakılanlar:',
    '  Mikla [Favoriler]: kategorisiz (beklenen: restaurants)',
  ].join('\n'));
  assert.equal(report(evaluateCategories([['Kahve Evi', ['Kahve'], 'cafes']])),
    '1 örnek, 1 doğru\nKesinlik: %100.0 (atanan kategorilerin doğru olanları)\nKapsam: %100.0 (kategorilenebilir yerlerin doğru kategorilenenleri)');
});

test('the evaluation runs from the command line', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/category-eval.mjs'], { cwd: new URL('../', import.meta.url) });
  assert.match(stdout, /^144 örnek, 144 doğru/);
});
