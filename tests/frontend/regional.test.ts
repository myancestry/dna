import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  closestGroup,
  comparisonGroups,
  comparisonLines,
  regionalHighlight,
} from '../../frontend/src/features/comparison/regional.ts';

test('all regions uses the pooled summary and never averages regional percentages', () => {
  const row = {
    scope: 'research_region',
    label: 'A',
    bp: 500_000,
    strict: false,
    n: 1,
    value: 0,
  };

  const rows = [
    row,
    { ...row, label: 'B', n: 3, value: 0.08 },
    { ...row, scope: 'research_global', label: 'All', n: 4, value: 0.06 },
    {
      ...row,
      scope: 'research_global',
      label: 'All',
      strict: true,
      n: 4,
      value: 0.04,
    },
    {
      ...row,
      scope: 'research_global',
      label: 'All',
      bp: 1_000_000,
      n: 2,
      value: 0.03,
    },
    {
      ...row,
      scope: 'global',
      label: 'All',
      bp: 1_000_000,
      n: 1,
      value: 0.02,
    },
    { ...row, scope: 'cohort', label: 'Outside', n: 200, value: 0.4 },
    { ...row, scope: 'population', label: 'Other', n: 36, value: 0.2 },
    { ...row, scope: 'region', label: 'A', bp: 1_500_000, value: 0 },
  ];

  const table = comparisonLines(rows, 'region', 500_000);

  assert.deepEqual(
    table.map((line) => line.label),
    ['B', 'All samples', 'A'],
  );

  assert.equal(table[2].cells[0]?.value, 0);
  assert.equal(table[2].cells[2]?.value, 0);

  assert.deepEqual(table[1].cells[0], {
    n: 4,
    value: 0.06,
    kind: 'pooled',
    label: 'All samples',
    flagged: true,
  });

  assert.deepEqual(table[1].cells[1], {
    n: 2,
    value: 0.03,
    kind: 'pooled',
    label: 'All samples',
    flagged: true,
  });

  assert.equal(table[1].count, null);
  assert.equal(table[1].cells.length, 6);

  assert.deepEqual(
    comparisonLines([row], 'region', 500_000)[0].cells.slice(1),
    new Array(5).fill(null),
  );

  const pooled = comparisonGroups(rows, 500_000, 'global');

  assert.equal(pooled.length, 1);
  assert.equal(pooled[0].value, 0.06);
  assert.equal(pooled[0].n, 4);
  assert.equal(pooled[0].label, 'All samples');
  assert.equal(pooled[0].flagged, true);
});

test('each inclusive cutoff independently selects the nearest unrounded regional mean', () => {
  const cutoffs = [0.5, 1, 1.5, 2, 5, 10].map((mb) => mb * 1e6);

  const rows = cutoffs.flatMap((bp, i) => {
    const row = {
      scope: 'region',
      label: 'A',
      bp,
      strict: false,
      n: 34,
      value: 0.500_049,
    };

    return [
      row,
      { ...row, label: 'B', value: 0.500_001, flagged: true },
      { ...row, label: 'Z', value: i === 4 ? 0.5 : 0.9 },
      { ...row, label: 'Ignored', value: 0.5, strict: true },
      { ...row, scope: 'global', label: 'All', value: 0.5 },
    ];
  });

  const choose = (data: typeof rows): (string | undefined)[] =>
    cutoffs.map((bp) => regionalHighlight(data, bp, 0.5).nearest?.label);

  assert.deepEqual(choose(rows), ['B', 'B', 'B', 'B', 'Z', 'B']);
  assert.deepEqual(choose([...rows].reverse()), choose(rows));
  assert.equal(regionalHighlight(rows, 500_000, 0.5).pooled?.value, 0.5);
  assert.equal(regionalHighlight(rows, 123, 0.5).nearest, undefined);

  const group = {
    label: 'B',
    kind: 'group' as const,
    value: 0.25,
    flagged: false,
  };

  const tied = [
    { ...group, kind: 'personal' as const, value: 0.5 },
    group,
    { ...group, label: 'A', value: 0.75 },
  ];

  assert.equal(closestGroup(tied, 0.5)?.label, 'A');
  assert.equal(closestGroup([...tied].reverse(), 0.5)?.label, 'A');
  assert.equal(closestGroup([{ ...group, kind: 'pooled' }], 0.5), undefined);
});

test('screened and full data select the largest available sample without order dependence', () => {
  const base = {
    scope: 'region',
    label: 'A',
    n: 6,
    bp: 500_000,
    value: 0.15,
    strict: false,
  };

  const full = { ...base, scope: 'research_region' };
  const rows = [base, { ...base, n: 4 }, full, { ...full, n: 5 }];

  assert.deepEqual(
    comparisonGroups(rows, base.bp, 'region'),
    comparisonGroups([...rows].reverse(), base.bp, 'region'),
  );

  const cohort = comparisonLines(
    [{ ...base, scope: 'cohort' }],
    'cohort',
    base.bp,
  );

  assert.equal(cohort.length, 1);
  assert.equal(cohort[0].count, 6);
  assert.equal(cohort[0].cells[0]?.flagged, false);
});

test('empty groups and tied means never invent values or depend on file order', () => {
  const entry = {
    scope: 'region',
    label: 'B',
    n: 3,
    bp: 500_000,
    value: 0.01,
    strict: false,
  };

  const measured = { ...entry, scope: 'research_region', n: 4, value: 0.015 };
  const records = [measured, entry, { ...measured, label: 'A' }];
  const groups = comparisonGroups(records, entry.bp, 'region');

  assert.deepEqual(
    groups.map((group) => group.label),
    ['A', 'B'],
  );

  assert.deepEqual(
    comparisonGroups([...records].reverse(), entry.bp, 'region'),
    groups,
  );

  assert.ok(
    groups.every(
      (group) =>
        group.flagged && group.n === 4 && group.value === measured.value,
    ),
  );

  assert.equal(closestGroup(groups, 0.03)?.label, 'A');
  assert.equal(closestGroup([], 0), undefined);

  assert.deepEqual(regionalHighlight([], 500_000, 0), {
    nearest: undefined,
    pooled: undefined,
  });

  const cohort = comparisonGroups(
    [{ ...entry, scope: 'cohort', flagged: true }],
    500_000,
    'cohort',
  );

  assert.equal(cohort[0].flagged, true);
});

test('the shared F-ROH calculation includes exact boundaries and uses one observed span', async () => {
  const { minimumBp, scoresFor } = await import('../../contracts/score.ts');

  const lengths = [...minimumBp, 999_999];

  const segments = lengths.map((length, i) => ({
    start: i * 20_000_000 + 1,
    end: i * 20_000_000 + length,
  }));

  const denominator_bp = 200_000_000;
  const total_roh_bp = lengths.reduce((sum, length) => sum + length, 0);
  const rows = scoresFor({ denominator_bp, total_roh_bp, segments });

  for (const { cutoff_bp, total_bp, fraction } of rows) {
    const expected = lengths
      .filter((length) => length >= cutoff_bp)
      .reduce((sum, length) => sum + length, 0);

    assert.equal(total_bp, expected);
    assert.equal(fraction, expected / denominator_bp);
  }

  assert.deepEqual(
    scoresFor({ denominator_bp, total_roh_bp: 0, segments: [] }).map(
      (row) => row.fraction,
    ),
    [0, 0, 0, 0, 0, 0],
  );
});
