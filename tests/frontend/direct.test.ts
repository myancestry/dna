import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directComparison } from '../../frontend/src/domain/direct.ts';
import catalog from '../../frontend/src/domain/experiments.json' with {
  type: 'json',
};
import type { Report } from '../../frontend/src/domain/report.ts';
import { cutoffs, thresholds } from '../../frontend/src/domain/roh.ts';
import { testReport } from '../fixtures/report.ts';

test('direct comparisons require matching PLINK, configuration and denominator', () => {
  const ref = catalog[0];
  const raw = testReport();

  const report: Report = {
    ...raw,
    denominator: { kind: 'observed_span' },
    engine_revision: ref.recipe,
    upstream_revision: ref.upstream,
    engine_version: ref.version,
    roh_maf_min: 0,
  };

  const direct = directComparison(report, ref);

  assert.ok(direct);
  assert.equal(direct.reference_sha256, ref.checksum);

  assert.deepEqual(
    direct.scores.map((score) => score.cutoff_bp),
    cutoffs,
  );

  assert.deepEqual(
    cutoffs,
    thresholds.map((threshold) => threshold.mb * 1e6),
  );

  assert.equal(directComparison(report), undefined);

  for (const mismatch of [
    { method: 'native' as const },
    { engine_revision: 'other' },
    { upstream_revision: 'other' },
    { engine_version: 'other' },
    { roh_maf_min: 0.05 },
    { denominator: raw.denominator },
    { config: { ...raw.config, min_snps: 50 } },
  ]) {
    assert.equal(directComparison({ ...report, ...mismatch }, ref), undefined);
  }
});
