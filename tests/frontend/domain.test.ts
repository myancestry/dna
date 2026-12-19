import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitViewport } from '../../frontend/src/app/view.ts';
import {
  comparisonRows,
  comparisonSummary,
  personalValue,
  standing,
  studyLabel,
} from '../../frontend/src/domain/comparison.ts';
import {
  dashboard,
  minimums,
  prettyMb,
} from '../../frontend/src/domain/dashboard.ts';
import {
  defaultStudy,
  publishedCohorts,
  publishedRegions,
  type StudyId,
  studies,
  studyIds,
} from '../../frontend/src/domain/published-references.ts';
import { validate } from '../../frontend/src/domain/report.ts';
import {
  bin,
  frohAt,
  interval,
  thresholds,
  totalAt,
} from '../../frontend/src/domain/roh.ts';
import { sources } from '../../frontend/src/domain/sources.ts';
import {
  checkFile,
  limits,
} from '../../frontend/src/features/analysis/files.ts';
import { pct } from '../../frontend/src/shared/format/numbers.ts';
import { measured, testReport } from '../fixtures/report.ts';

test('valid report and inclusive coordinates', () => {
  const r = testReport();

  assert.equal(validate(r), r);
  assert.equal(
    r.segments.reduce((sum, s) => sum + interval(s), 0),
    r.total_roh_bp,
  );
  assert.equal(r.segments.length, 24);
});
test('report rejects overlapping segments, inconsistent lengths and invalid config', () => {
  assert.throws(() => validate({}));
  const r = testReport();
  r.segments.push({ ...r.segments[0] });
  assert.throws(() => validate(r));
  const s = testReport();
  s.total_roh_bp += 1;
  assert.throws(() => validate(s));
  assert.throws(() => validate({ ...testReport(), config: {} }));
});
test('segment boundaries are exclusive and unambiguous', () => {
  assert.deepEqual(
    [
      999_999, 1_000_000, 1_499_999, 1_500_000, 2_000_000, 5_000_000,
      10_000_000, 20_000_000,
    ].map(bin),
    [0, 1, 1, 2, 3, 4, 5, 5],
  );
});
test('chromosome contributions sum to the reported F-ROH', () => {
  const r = testReport();
  const values = dashboard(r, r.config.min_length_bp).rows.map(
    (row) => row.fraction,
  );
  assert.equal(values.length, 22);
  assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) - r.f_roh) < 1e-10);
});
test('published reference data preserve both thresholds and sample means', () => {
  assert.equal(publishedRegions.length, 7);
  assert.equal(
    publishedRegions.find((r) => r.label === 'Europe')?.overHalfMb,
    0.046,
  );
  assert.equal(
    publishedRegions.find((r) => r.label === 'Europe')?.overFiveMb,
    0.0021,
  );
  assert.ok(publishedRegions.every((r) => r.overFiveMb <= r.overHalfMb));
});

test('cumulative ROH thresholds use inclusive lengths, never infer missing short segments', () => {
  const r = testReport();
  const lengths = [
    499_999, 500_000, 1_000_000, 1_500_000, 2_000_000, 5_000_000, 10_000_000,
    20_000_000,
  ];
  r.config = { ...r.config, min_length_bp: 500_000 };
  r.segments = lengths
    .slice(1)
    .map((length, i) => ({ chromosome: i + 1, start: 1, end: length }));
  r.total_roh_bp = r.segments.reduce((total, s) => total + interval(s), 0);
  r.f_roh = r.total_roh_bp / r.denominator_bp;
  assert.equal(frohAt(r, 0.5), r.f_roh);
  assert.equal(
    frohAt(r, 0.5, true),
    (r.total_roh_bp - 500_000) / r.denominator_bp,
  );
  assert.ok(
    Math.abs(
      measured(r, 1.5) - measured(r, 1.5, true) - 1_500_000 / r.denominator_bp,
    ) < 1e-12,
  );
  assert.equal(frohAt(r, 10), 30_000_000 / r.denominator_bp);
  const values = thresholds.map((t) => measured(r, t.mb));

  assert.ok(values.every((value, i) => i === 0 || value <= values[i - 1]));
  r.config.min_length_bp = 1_000_000;
  assert.equal(frohAt(r, 0.5), null);
  assert.equal(frohAt(null, 1), null);
  r.segments = [];
  assert.equal(frohAt(r, 5), 0);
});

test('comparison inserts personal result at its numeric rank and uses one shared scale', () => {
  const references = [
    { label: 'Low', value: 0.002 },
    { label: 'High', value: 0.03 },
  ];
  const chart = comparisonRows(references, 0.014);

  assert.deepEqual(
    chart.rows.map((r) => r.label),
    ['High', 'Your genome', 'Low'],
  );
  assert.equal(chart.marker, (0.014 / chart.maximum) * 100);
  assert.ok(comparisonRows(references, 0.2).maximum > 0.2);
  assert.equal(comparisonRows(references, 0).marker, 0);
  assert.equal(comparisonRows(references, null).marker, null);
  assert.equal(comparisonRows(references, null).rows.length, 2);
  assert.equal(comparisonRows([], 0).rows.length, 1);
});

test('all 21 published research cohorts are preserved', () => {
  assert.equal(publishedCohorts.length, 21);
  assert.equal(
    publishedCohorts.find((r) => r.label === 'Australia - QIMR')?.value,
    0.0022,
  );
  assert.equal(
    publishedCohorts.find((r) => r.label === 'Sweden - NSPHS')?.value,
    0.0283,
  );
});

test('pie slices and disjoint bars count the same runs at exact boundaries', () => {
  const lengths = [
    500_000, 999_999, 1_000_000, 1_499_999, 1_500_000, 1_999_999, 2_000_000,
    4_999_999, 5_000_000, 9_999_999, 10_000_000, 19_999_999, 20_000_000,
  ];
  const report = testReport();
  report.segments = lengths.map((end, i) => ({
    chromosome: i + 1,
    start: 1,
    end,
  }));
  report.total_roh_bp = lengths.reduce((a, b) => a + b, 0);
  report.f_roh = report.total_roh_bp / report.denominator_bp;
  const m = dashboard(validate(report), 500_000);

  assert.deepEqual(
    m.bins.map((b) => b.count),
    [2, 2, 2, 2, 2, 3],
  );
  assert.deepEqual(
    m.bins.map((g) => g.share),
    [15.38, 15.38, 15.38, 15.38, 15.38, 23.08],
  );
  assert.equal(m.count, 13);
  assert.equal(m.rows[0].runs[0].start, 0);
  assert.equal(m.rows[0].runs[0].mb, 0.5);
  const filtered = dashboard(report, 5_000_000);

  assert.deepEqual(
    filtered.bins.map((g) => g.count),
    [0, 0, 0, 0, 2, 3],
  );
  assert.deepEqual(filtered.profile, m.profile);
  assert.equal(filtered.count, 5);
  assert.equal(filtered.occupied, 5);
  assert.equal(filtered.snps, m.snps);

  for (const row of m.profile) {
    const atMinimum = dashboard(report, row.bp);
    assert.equal(atMinimum.score, row.share);
    assert.equal(
      atMinimum.score,
      `${(100 * measured(report, row.min)).toFixed(2)}%`,
    );
    assert.equal(atMinimum.rows.flatMap((r) => r.runs).length, atMinimum.count);
    assert.equal(
      atMinimum.bins.flatMap((b) => b.segments).length,
      atMinimum.count,
    );
  }
});

test('custom minimum, zero runs and a missing assembly remain meaningful', () => {
  const r = testReport();
  r.config = { ...r.config, min_length_bp: 1_050_000 };
  r.src.assembly = 'unrecognised';
  assert.deepEqual(
    minimums(r),
    [1_050_000, 1_500_000, 2_000_000, 5_000_000, 10_000_000],
  );
  assert.throws(() => dashboard(r, 1_000_000));
  const m = dashboard(r, 1_050_000);

  assert.deepEqual(
    m.profile.slice(0, 2).map((t) => t.share),
    ['N/M', 'N/M'],
  );
  assert.equal(m.assembly, 'Unknown build');
  assert.ok(m.rows.every((row) => row.length === m.maxChromosome));
  const empty = dashboard(r, 20_000_000);

  assert.equal(empty.total, 0);
  assert.equal(empty.score, '0.00%');
  assert.ok(empty.bins.every((g) => g.share === 0));
  assert.equal(prettyMb(0), '0');
  assert.equal(prettyMb(100), '100');
  assert.equal(prettyMb(0.001), '0.001');
});

test('viewport fallback always fits the available safe area', () => {
  for (const width of [
    200, 280, 320, 390, 499, 500, 568, 734, 735, 1079, 1080, 1440, 2000,
  ]) {
    for (const height of [200, 300, 480, 549, 550, 649, 650, 768, 1024]) {
      const v = fitViewport(width, height);
      assert.ok(v.scale > 0 && v.scale <= 1);
      assert.ok(v.width * v.scale <= width + 0.0001);
      assert.ok(v.height * v.scale <= height + 0.0001);
      assert.ok(v.width >= 319 && v.height >= (v.land ? 299 : 464));
    }
  }
});

test('legacy reports remain valid and malformed metadata is rejected', () => {
  const report = testReport();
  const metadata = {
    engine_revision: 'a'.repeat(40),
    upstream_revision: 'b'.repeat(40),
    roh_maf_min: 0,
    marker_panel_sha256: 'c'.repeat(64),
  };
  assert.equal(
    validate({ ...report, ...metadata }).marker_panel_sha256,
    metadata.marker_panel_sha256,
  );

  for (const invalid of [
    { engine_revision: 'v2' },
    { marker_panel_sha256: 'invalid' },
    { roh_maf_min: 0.6 },
    { upstream_revision: 7 },
  ]) {
    assert.throws(() => validate({ ...report, ...invalid }));
  }
  assert.throws(() => validate({ ...testReport(), src: { assembly: 42 } }));
  assert.throws(() =>
    validate({ ...testReport(), heterozygous_snps: 0, homozygous_snps: 0 }),
  );
});

test('published totals and percentages preserve units, coverage and cutoff edges', () => {
  const r = testReport();

  assert.equal(
    studies.lengthFive.rows.find((row) => row.label === 'Europe')?.value,
    5.5,
  );
  assert.equal(
    studies.lengthHalf.rows.find((row) => row.label === 'Europe')?.sd,
    31.3,
  );
  assert.equal(studies.lengthEurope.rows.length, 8);
  assert.equal(studies.europe.rows.length, 8);
  assert.equal(studies.overOneHalfMb.rows[0].n, 866);
  assert.equal(personalValue(r, studies.overOneHalfMb), frohAt(r, 1.5));
  assert.equal(personalValue(r, studies.lengthHalf), r.total_roh_bp / 1e6);
  r.config.min_length_bp = 1_000_000;
  assert.equal(personalValue(r, studies.lengthHalf), null);
  assert.ok(thresholds.every((t) => t.sources.length > 0));
});

test('file acceptance covers every raw extension and enforces the correct size limit', () => {
  const file = (name: string): File => new File(['data'], name);

  for (const name of ['input.tXt', 'input.CSV', 'input.tsv', 'input.vcf']) {
    checkFile(file(name), true);
  }
  checkFile(file('report.JSON'), false);
  assert.throws(() => checkFile(file('report.vcf'), false));
  assert.throws(() => checkFile(file('report.zip'), true));

  for (const raw of [true, false]) {
    const selection = file(raw ? 'test.txt' : 'test.json');
    Object.defineProperty(selection, 'size', {
      value: (raw ? limits.rawMiB : limits.reportMiB) * 1024 * 1024 + 1,
    });
    assert.throws(() => checkFile(selection, raw), /exceeds/);
  }
});

test('comparison descriptions use the displayed precision and actual reference count', () => {
  const rows = [{ value: 0.005 }, { value: 0.015 }];

  assert.equal(
    standing(0.01, rows, 'sample'),
    'Above 1 and below 1 sample averages',
  );
  assert.equal(standing(0, rows, 'sample'), 'Below both sample averages');
  assert.equal(
    standing(0.015_001, [rows[1]], 'cohort'),
    'Equal to the cohort average',
  );
  assert.equal(
    standing(0.005, [rows[0], rows[0], rows[1]], 'sample'),
    'Matches 2 of 3 sample averages',
  );
});

test('the comparison summary follows the selected minimum independently of the published chart', () => {
  const r = testReport();
  const compare = (id: StudyId, mb: number): string => {
    const series = studies[id];
    const model = dashboard(r, mb * 1e6);
    return comparisonSummary(model, series, personalValue(r, series));
  };

  for (const { mb } of thresholds) {
    const model = dashboard(r, mb * 1e6);
    assert.equal(model.score, pct(measured(r, mb)));
    assert.equal(personalValue(r, studies.lengthHalf), 111.7);
    assert.equal(defaultStudy(mb), 'overOneHalfMb');
  }
  assert.equal(compare('overHalfMb', 0.5), 'Below 6 of 7 regional averages');
  assert.equal(compare('overFiveMb', 5), 'Above 6 of 7 regional averages');
  assert.equal(compare('overFiveMb', 10), '3 of 24 runs - 38.2 Mb');
  assert.equal(compare('overFiveMb', 20), 'No runs at this minimum');
  assert.equal(compare('overOneHalfMb', 1.5), 'Above all 21 cohort averages');
  r.config.min_length_bp = 1_000_000;
  assert.equal(personalValue(r, studies.overHalfMb), null);
  r.segments[14].end -= 100_000;
  assert.equal(interval(r.segments[14]), 5e6);
  assert.equal(compare('overFiveMb', 5), '10 of 24 runs - 84.7 Mb');
});

test('all published series have a source, a unique label and a consistent unit and cutoff', () => {
  const r = testReport();

  assert.equal(new Set(studyIds.map((id) => studyLabel(studies[id]))).size, 7);
  assert.deepEqual(
    studyIds.filter((id) => studies[id].strict),
    ['overFiveMb', 'overHalfMb', 'lengthFive', 'lengthHalf'],
  );

  for (const study of Object.values(studies)) {
    assert.ok(sources[study.source].doi);
    assert.ok(study.rows.length > 0);
    assert.ok(
      study.rows.every((row) => row.value >= 0 && Number.isFinite(row.value)),
    );
    assert.equal(personalValue(null, study), null);
    const min = study.minimum * 1e6;
    r.segments = [{ chromosome: 1, start: 1, end: min }];
    assert.equal(
      personalValue(r, study),
      study.strict
        ? 0
        : study.metric === 'Total'
          ? study.minimum
          : min / r.denominator_bp,
    );
    r.segments[0].end += 1;
    assert.equal(
      personalValue(r, study),
      (min + 1) / (study.metric === 'Total' ? 1e6 : r.denominator_bp),
    );
    assert.equal(
      personalValue(
        { ...r, config: { ...r.config, min_length_bp: min + 1 } },
        study,
      ),
      null,
    );
  }
});

test('published ties, empty samples and absent reports keep distinct results', () => {
  const sample = { label: 'A', value: 0.005 };
  const tied = comparisonRows([sample], sample.value);

  assert.equal(tied.rows[0].personal, true);
  assert.equal(tied.rows[1].label, 'A');
  assert.deepEqual(comparisonRows([], null).rows, []);
  assert.equal(
    comparisonSummary(null, studies.europe, null),
    'Published means',
  );
  assert.equal(standing(0.1, [sample], 'sample'), 'Above the sample average');
  const r = testReport();
  r.segments = r.segments.slice(0, 1);
  assert.equal(
    comparisonSummary(dashboard(r, 1e6), studies.europe, null),
    '1 run - 1.1 Mb',
  );
});

test('unknown data, invalid cutoffs, empty references and displayed ties have distinct outcomes', () => {
  const r = testReport();

  for (const cutoff of [0, -1, NaN, Infinity]) {
    assert.equal(frohAt(r, cutoff), null);
  }
  assert.throws(() => validate({ ...r, synthetic_demo: true }), /Synthetic/);
  assert.equal(standing(0.01, [], 'sample'), '');
  assert.equal(
    standing(0.01, [{ value: 0.02 }], 'sample'),
    'Below the sample average',
  );
  assert.equal(
    standing(0.01, [{ value: 0.01 }], 'sample'),
    'Equal to the sample average',
  );
});

test('Direct comparisons share the six inclusive scores, including flagged zeroes', () => {
  const r = testReport();
  const denominator = r.denominator_bp;
  const cuts = [
    500_000, 1_000_000, 1_500_000, 2_000_000, 5_000_000, 10_000_000,
  ];
  r.segments = [{ chromosome: 1, start: 1, end: 5_000_000 }];
  r.total_roh_bp = 5_000_000;
  r.f_roh = r.total_roh_bp / denominator;
  r.direct = {
    id: 'example',
    reference_sha256: '0'.repeat(64),
    scores: cuts.map((cutoff_bp) => ({
      cutoff_bp,
      strict: false,
      flagged: true,
      total_bp: cutoff_bp <= 5_000_000 ? 5_000_000 : 0,
      fraction: cutoff_bp <= 5_000_000 ? 5_000_000 / denominator : 0,
      denominator_bp: denominator,
    })),
  };
  assert.deepEqual(minimums(r), cuts);

  for (const bp of cuts) {
    const model = dashboard(r, bp);
    const expected = bp <= 5_000_000 ? 5_000_000 : 0;
    assert.equal(model.fraction, expected / denominator);
    assert.equal(frohAt(r, bp / 1e6), model.fraction);
    assert.equal(model.flagged, true);
    assert.ok(model.profile.every((row) => row.flagged));
    assert.equal(totalAt(r, bp / 1e6), expected);
  }
  assert.equal(personalValue(r, studies.lengthEurope), 5);
  assert.equal(personalValue(r, studies.overOneHalfMb), r.f_roh);
  assert.equal(frohAt(r, 5, true), 0);
  assert.equal(totalAt(r, 5, true), 0);
  assert.equal(personalValue(r, studies.lengthFive), 0);
  assert.equal(personalValue(r, studies.lengthHalf), 5);
  assert.equal(personalValue(r, studies.overHalfMb), r.f_roh);
  assert.equal(personalValue(r, studies.overFiveMb), 0);
  assert.equal(totalAt(r, 0), null);
  assert.equal(totalAt(r, Number.NaN), null);
  assert.equal(totalAt(r, 3), null);
  assert.throws(() => dashboard(r, 3_000_000), /Unknown minimum/);
});
