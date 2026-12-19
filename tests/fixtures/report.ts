import type { Report } from '../../frontend/src/domain/report.ts';
import { frohAt, interval } from '../../frontend/src/domain/roh.ts';

const CONFIG = {
  min_snps: 100,
  min_length_bp: 500_000,
  max_gap_bp: 1_000_000,
  max_heterozygous: 1,
  max_density_bp_per_snp: 50_000,
  window_snps: 50,
};

export function testReport(): Report {
  const lengths = [
    1.1, 1.2, 1.3, 1.4, 1.5, 1.5, 1.6, 1.7, 1.8, 1.9, 2.1, 2.4, 3.2, 4.2, 5.1,
    5.4, 5.7, 6.2, 7.2, 8.0, 9.0, 10.2, 12.0, 16.0,
  ];

  const segments = lengths.map((length, i) => {
    const start = (10 + (i >= 22 ? 60 : 0)) * 1e6;

    return {
      chromosome: (i % 22) + 1,
      start,
      end: start + Math.round(length * 1e6) - 1,
      marker_count: null,
    };
  });

  const total = segments.reduce((sum, segment) => sum + interval(segment), 0);
  const denominator = 2_700_000_000;

  return {
    synthetic_demo: false,
    src: {
      format: 'table',
      assembly: 'GRCh37',
      notes: ['Test-only report fixture.'],
    },
    method: 'plink',
    config: { ...CONFIG },
    denominator: { kind: 'provided', length_bp: denominator },
    denominator_bp: denominator,
    total_roh_bp: total,
    f_roh: total / denominator,
    homozygous_snps: 427_800,
    heterozygous_snps: 192_200,
    segments,
    import: {
      records_seen: 620_000,
      accepted_snps: 620_000,
    },
  };
}

export function measured(report: Report, mb: number, strict = false): number {
  const score = frohAt(report, mb, strict);

  if (score === null) {
    throw new Error(`Expected a measured score at ${mb} Mb`);
  }

  return score;
}
