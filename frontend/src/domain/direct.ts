import type { Experiment } from '../../../contracts/reference.ts';
import { scoresFor } from '../../../contracts/score.ts';
import type { DirectResult, Report } from './report.ts';

export function directComparison(
  report: Report,
  reference?: Experiment,
): DirectResult | undefined {
  if (
    !reference ||
    report.method !== 'plink' ||
    report.engine_revision !== reference.recipe ||
    report.upstream_revision !== reference.upstream ||
    report.engine_version !== reference.version ||
    report.roh_maf_min !== 0 ||
    report.denominator.kind !== 'observed_span' ||
    !Object.entries(report.config).every(
      ([key, value]) => reference.config[key] === value,
    )
  ) {
    return undefined;
  }

  return {
    id: reference.id,
    reference_sha256: reference.checksum,
    scores: scoresFor(report).map((score) => ({
      ...score,
      strict: false,
    })),
  };
}
