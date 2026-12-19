import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  contributions,
  guide,
  inspect,
  qc,
  sources,
} from '../../frontend/src/app/details.ts';
import { dashboard } from '../../frontend/src/domain/dashboard.ts';
import { studies } from '../../frontend/src/domain/published-references.ts';
import { frohAt, totalAt } from '../../frontend/src/domain/roh.ts';
import { closestGroup } from '../../frontend/src/features/comparison/regional.ts';
import {
  paginateNotes,
  wrapRows,
} from '../../frontend/src/shared/ui/detail.ts';
import { testReport } from '../fixtures/report.ts';

test('segment details preserve known marker counts and missing counts', () => {
  const segment = testReport().segments[0];
  const result = inspect('Segments', [
    { ...segment, marker_count: 120 },
    { ...segment, marker_count: null },
  ]);

  assert.equal(result.rows?.[0][4], '120');
  assert.equal(result.rows?.[1][4], '—');
  assert.deepEqual(inspect('Empty', []).rows, []);
});

test('guide and chromosome details preserve their supplied data', () => {
  const url = 'https://example.com/source';
  assert.equal(guide(url).sourceUrl, url);
  assert.equal(guide().sourceUrl, undefined);
  const model = dashboard(testReport(), 500_000);
  assert.equal(contributions(model).rows?.length, model.rows.length);
});

test('reference details distinguish sample sizes, deviations and absent statistics', () => {
  assert.equal(sources(studies.overOneHalfMb).headers?.at(-1), 'n');
  const lengths = sources(studies.lengthFive);
  assert.equal(lengths.headers?.at(-1), 'SD (Mb)');
  assert.equal(lengths.rows?.[0].length, 3);
  assert.equal(sources(studies.europe).headers?.length, 2);
  const empty = sources({ ...studies.europe, rows: [] });
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.headers?.length, 2);
  const zero = sources({
    ...studies.lengthFive,
    rows: [{ label: 'Example', value: 0, sd: 0 }],
  });
  assert.deepEqual(zero.rows, [['Example', '0', '0']]);
});

test('quality control handles absent metadata and empty direct reports', () => {
  const report = testReport();
  assert.equal(qc({ ...report, import: undefined }).rows?.length, 4);
  assert.equal(
    qc({ ...report, import: { example: 'text' } }).rows?.at(-1)?.[1],
    'text',
  );
  const direct = { id: 'test', reference_sha256: 'a'.repeat(64), scores: [] };
  const empty = { ...report, direct, segments: [], total_roh_bp: 0, f_roh: 0 };
  assert.ok(
    qc(empty).notes?.some((note) => note.includes('No qualifying runs')),
  );
  assert.equal(qc({ ...report, direct }).notes?.length, 2);
  assert.equal(frohAt(empty, 1), null);
  assert.equal(totalAt(empty, 1), null);
});

test('detail pagination and wrapping preserve empty cells and exact boundaries', () => {
  assert.deepEqual(paginateNotes([]), []);
  assert.deepEqual(paginateNotes(['a'.repeat(359), 'b', 'c']), [
    ['a'.repeat(359), 'b'],
    ['c'],
  ]);
  assert.deepEqual(wrapRows([['a'.repeat(64), '']]), [['a'.repeat(64), '']]);
  assert.deepEqual(wrapRows([['a'.repeat(65), '']]), [
    ['a'.repeat(64), ''],
    ['a', ''],
  ]);
});

test('nearest group ignores non-group entries and resolves finite ties by label', () => {
  const group = { kind: 'group' as const, flagged: false, value: 0.25 };
  const a = { ...group, label: 'A' };
  const b = { ...group, label: 'B' };
  assert.equal(closestGroup([b, a], 0.5), a);
  assert.equal(closestGroup([a, b], 0.5), a);
  assert.equal(closestGroup([], 0.5), undefined);
  assert.equal(closestGroup([a], Number.POSITIVE_INFINITY), undefined);
});
