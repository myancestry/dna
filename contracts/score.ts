export const minimumBp = [
  500_000, 1_000_000, 1_500_000, 2_000_000, 5_000_000, 10_000_000,
] as const;

interface Score {
  cutoff_bp: (typeof minimumBp)[number];
  total_bp: number;
  fraction: number;
}

export function scoresFor(report: {
  denominator_bp: number;
  total_roh_bp: number;
  segments: readonly {
    start: number;
    end: number;
  }[];
}): Score[] {
  const totals = minimumBp.map(() => 0);

  for (const { start, end } of report.segments) {
    const length = end - start + 1;

    for (const [index, bp] of minimumBp.entries()) {
      if (length < bp) {
        break;
      }

      totals[index] += length;
    }
  }

  if (totals[0] !== report.total_roh_bp || report.denominator_bp <= 0) {
    throw new Error('Unexpected lengths in the PLINK report.');
  }

  return minimumBp.map((cutoff_bp, index) => ({
    cutoff_bp,
    total_bp: totals[index],
    fraction: totals[index] / report.denominator_bp,
  }));
}
