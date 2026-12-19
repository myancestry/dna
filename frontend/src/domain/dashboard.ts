import { tr } from '../i18n/locale.ts';
import { decimal, pct, range } from '../shared/format/numbers.ts';
import { CHR } from './chromosome-lengths.ts';
import type { Report, Segment } from './report.ts';
import {
  bin,
  cutoffs,
  directScore,
  interval,
  ranges as labels,
  MB,
  thresholds,
} from './roh.ts';

export const defaultMinimum: number = cutoffs[0];

export function minimums(report: Report | null): number[] {
  if (report?.direct) {
    return cutoffs.filter((bp) => directScore(report, bp) !== undefined);
  }

  const floor = report?.config.min_length_bp ?? defaultMinimum;

  return [floor, ...cutoffs.filter((bp) => bp > floor)];
}

export const prettyMb = (n: number): string =>
  decimal(Number(n.toFixed(n < 0.01 ? 6 : 2)));

const buckets = (n: number): Segment[][] =>
  Array.from({ length: n }, (): Segment[] => []);

export function dashboard(report: Report, minimumBp: number): Dashboard {
  const {
    denominator_bp: denominator,
    config: { min_length_bp: floor },
    src: { assembly },
    homozygous_snps,
    heterozygous_snps,
  } = report;

  if (!Number.isSafeInteger(minimumBp) || minimumBp < floor) {
    throw new Error('Minimum below the original calling threshold.');
  }

  const segments: Segment[] = [];
  const chromosomes = buckets(22);
  const ranges = buckets(cutoffs.length);

  const lengths = new Array(22).fill(0);
  const ends = new Array(22).fill(0);
  const cumulative = cutoffs.map(() => 0);

  const selected = directScore(report, minimumBp);

  if (report.direct && !selected) {
    throw new Error('Unknown minimum length.');
  }

  let bp = selected?.total_bp ?? 0;
  let longest = 0;

  for (const segment of report.segments) {
    const length = interval(segment);
    const chromosome = segment.chromosome - 1;
    const bucket = bin(length);

    ends[chromosome] = Math.max(ends[chromosome], segment.end);

    if (!report.direct && length >= defaultMinimum) {
      cumulative[bucket] += length;
    }

    if (length < minimumBp) {
      continue;
    }

    segments.push(segment);
    chromosomes[chromosome].push(segment);
    ranges[bucket].push(segment);
    lengths[chromosome] += length;
    longest = Math.max(longest, length);

    if (!selected) {
      bp += length;
    }
  }

  if (!report.direct) {
    for (let index = cumulative.length - 2; index >= 0; index -= 1) {
      cumulative[index] += cumulative[index + 1];
    }
  }

  const profile = thresholds.map(({ mb }, index) => {
    const score = directScore(report, cutoffs[index]);
    const measured = floor <= cutoffs[index];
    const length = measured ? (score?.total_bp ?? cumulative[index]) : 0;
    const flagged = measured && Boolean(score?.flagged);

    return {
      min: mb,
      bp: cutoffs[index],
      measured,
      flagged,
      length,
      share: measured
        ? pct(score?.fraction ?? length / denominator) + (flagged ? '*' : '')
        : 'N/M',
    };
  });

  const fraction = selected?.fraction ?? bp / denominator;
  const count = segments.length;
  const total = bp / MB;
  const snps = homozygous_snps + heterozygous_snps;

  const bins = ranges.map((bucketSegments, index) => ({
    label:
      index === 0 && floor < defaultMinimum
        ? `<${cutoffs[1] / MB}`
        : range(labels[index]),
    segments: bucketSegments,
    count: bucketSegments.length,
    measured: floor < (cutoffs[index + 1] ?? Number.POSITIVE_INFINITY),
    share:
      count > 0
        ? Number(((bucketSegments.length * 100) / count).toFixed(2))
        : 0,
  }));

  const known = Object.hasOwn(CHR, assembly)
    ? CHR[assembly as keyof typeof CHR]
    : undefined;

  const fallback = Math.max(250 * MB, ...ends);

  const rows = chromosomes.map((chromosomeSegments, index) => ({
    chr: index + 1,
    segments: chromosomeSegments,
    length: Math.max(ends[index], known?.[index] ?? fallback) / MB,
    mb: lengths[index] / MB,
    fraction: lengths[index] / denominator,
    share: pct(lengths[index] / denominator),
    runs: chromosomeSegments.map((segment) => ({
      start: (segment.start - 1) / MB,
      mb: interval(segment) / MB,
    })),
  }));

  return {
    minimum: minimumBp / MB,
    direct: Boolean(report.direct),
    flagged: Boolean(selected?.flagged),
    denominator,
    assembly: known ? assembly : tr('Unknown build'),
    method: report.method,
    count,
    total,
    longest: longest / MB,
    mean: count > 0 ? total / count : 0,
    fraction,
    score: pct(fraction),
    segments,
    profile,
    bins,
    rows,
    maxChromosome: Math.max(...rows.map((row) => row.length)),
    maxBin: Math.max(1, ...bins.map((bucket) => bucket.count)),
    maxProfile: Math.max(1, ...profile.map((entry) => entry.length)),
    occupied: rows.filter((row) => row.runs.length > 0).length,
    snps,
    originalCount: report.segments.length,
    originalMinimum: floor / MB,
    homo: homozygous_snps / snps,
    hetero: heterozygous_snps / snps,
  };
}

export interface Dashboard {
  minimum: number;
  direct: boolean;
  flagged: boolean;
  denominator: number;
  assembly: string;
  method: Report['method'];
  count: number;
  total: number;
  longest: number;
  mean: number;
  fraction: number;
  score: string;
  segments: Segment[];
  profile: {
    min: number;
    bp: number;
    measured: boolean;
    flagged: boolean;
    length: number;
    share: string;
  }[];
  bins: {
    label: string;
    segments: Segment[];
    count: number;
    measured: boolean;
    share: number;
  }[];
  rows: {
    chr: number;
    segments: Segment[];
    length: number;
    mb: number;
    fraction: number;
    share: string;
    runs: { start: number; mb: number }[];
  }[];
  maxChromosome: number;
  maxBin: number;
  maxProfile: number;
  occupied: number;
  snps: number;
  originalCount: number;
  originalMinimum: number;
  homo: number;
  hetero: number;
}

export type Inspect = (
  title: string,
  segments: Segment[],
  description?: string[],
) => void;
