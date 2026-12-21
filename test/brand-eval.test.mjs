import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { brandBenchmark } from '../tools/brand-eval.mjs';

test('blind brand evaluation ignores metadata, duplicate names and ambiguous references', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pv-brands-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sample = { 'amenity/cafe': ['Coffee Lab', 'Café Uno', 'Cafe Uno', 'Pizzeria Sol', 'A', 'Plain'],
    'shop/books': ['A', 'Bookstore Beta'] };
  const summary = await brandBenchmark(async path => {
    const file = join(root, 'data/brands', path + '.json');
    const data = { items: [...(sample[path] || []).map(name => ({ tags: { name, brand: 'Hospital' } })), {}] };
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data));
    return data;
  });
  assert.deepEqual(summary, { total: 5, ambiguous: 1, correct: 3, wrong: 1, abstained: 1, precision: 0.75, coverage: 0.6 });
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/brand-eval.mjs', root]);
  assert.deepEqual(JSON.parse(stdout), summary);
});
