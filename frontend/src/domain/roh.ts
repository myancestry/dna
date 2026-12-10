import type { Report, Segment } from './report.ts';
import type { Source } from './sources.ts';
export const thresholds = [
  {
    mb: 0.5,
    sources: ['hgdp', 'europe'],
    detail:
      'This broad measure includes short runs that can reflect common DNA patterns in a population. Testing more markers can reveal more of these short runs.'
  },
  {
    mb: 1,
    sources: ['hgdp', 'worldwide'],
    detail:
      'Runs of 1–2 Mb are common even in large populations. They can trace back to shared ancestors many generations ago.'
  },
  {
    mb: 1.5,
    sources: ['europe', 'cohorts'],
    detail:
      'In 249 people from Orkney, F-ROH at this cutoff correlated strongly with parental relatedness estimated from family trees (r = 0.86).'
  },
  {
    mb: 2,
    sources: ['europe', 'hgdp'],
    detail:
      'This cutoff excludes many short runs linked to population history. In Orkney, runs up to 4 Mb were common even when parents had no known recent ancestor in common.'
  },
  {
    mb: 5,
    sources: ['europe', 'hgdp'],
    detail:
      'Recombination breaks up inherited DNA over generations. Focusing on runs this long gives more weight to recent shared ancestry.'
  },
  {
    mb: 10,
    sources: ['hgdp', 'review'],
    detail:
      'Across 17 populations, total length of runs over 10 Mb correlated most strongly with pedigree estimates of inbreeding. A long run cannot establish a specific family relationship.'
  }
] as const satisfies readonly { mb: number; detail: string; sources: readonly [Source, ...Source[]] }[];

export const MB = 1_000_000;
export const cutoffs = thresholds.map(t => t.mb * MB);
export const ranges = thresholds.map(({ mb }, i) => {
  const next = thresholds[i + 1]?.mb;
  return next ? `${mb}–${next}` : `≥${mb}`;
});
export const interval = ({ start, end }: Segment) => end - start + 1;
export function bin(length: number) {
  let i = 0;
  while (i + 1 < cutoffs.length && length >= cutoffs[i + 1]) {
    i++;
  }
  return i;
}

export function totalAt(report: Report | null, minimumMb: number, strict = false): number | null {
  if (!report || !Number.isFinite(minimumMb) || minimumMb <= 0) {
    return null;
  }
  const minimumBp = minimumMb * MB;
  if (report.config.min_length_bp > minimumBp) {
    return null;
  }
  return report.segments.reduce((total, segment) => {
    const length = interval(segment);
    return total + ((strict ? length > minimumBp : length >= minimumBp) ? length : 0);
  }, 0);
}

export function frohAt(report: Report | null, minimumMb: number, strict = false): number | null {
  const sum = totalAt(report, minimumMb, strict);
  return sum === null || !report ? null : sum / report.denominator_bp;
}
