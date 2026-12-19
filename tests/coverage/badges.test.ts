import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeBadges } from './badges.ts';
import { metric } from './gate.ts';

interface CoverageMetrics {
  lines: ReturnType<typeof metric>;
  branches: ReturnType<typeof metric>;
}

interface CoverageResults {
  frontend: CoverageMetrics;
  backend: CoverageMetrics;
}

const full = metric({ covered: 1, total: 1 });
const partial = metric({ covered: 14, total: 15 });

const results: CoverageResults = {
  frontend: { lines: full, branches: partial },
  backend: { lines: partial, branches: full },
};

test('README badges show both layers, round and persist when tests fail', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'mydna-'));

  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const dir = join(root, 'badges');

  const read = (): string[] =>
    ['frontend', 'backend'].map((layer) =>
      readFileSync(join(dir, `${layer}.svg`), 'utf8'),
    );

  writeBadges(results, dir);

  const original = read();

  assert.ok(
    original[0].includes('Frontend coverage, 100.00% lines, 93.33% branches'),
  );

  assert.ok(
    original[1].includes('Backend coverage, 93.33% lines, 100.00% branches'),
  );

  for (const lines of [
    metric({ covered: 9, total: 10 }),
    metric({ covered: 0, total: 0 }),
    { ...full, percent: Number.NaN },
    { ...partial, percent: 100 },
    { ...full, pass: false },
  ]) {
    const changed = {
      frontend: results.backend,
      backend: { lines, branches: full },
    };

    assert.throws(() => writeBadges(changed, dir), /invalid or failing/);
    assert.deepEqual(read(), original);
  }

  writeBadges({ ...results, frontend: results.backend }, dir);

  assert.notEqual(read()[0], original[0]);
  assert.equal(read()[1], original[1]);
});
