import { tr } from '../i18n/locale.ts';
import { decimal, pct, range } from '../shared/format/numbers.ts';
import { CHR } from './chromosome-lengths.ts';
import type { Report, Segment } from './report.ts';
import { bin, cutoffs, interval, ranges as labels, MB, thresholds } from './roh.ts';

export const defaultMinimum = cutoffs[0];
export function minimums(report: Report | null) {
  const floor = report?.config.min_length_bp ?? defaultMinimum;
  return [floor, ...cutoffs.filter(n => n > floor)];
}
export const prettyMb = (n: number) => decimal(Number(n.toFixed(n < 0.01 ? 6 : 2)));
const buckets = (n: number) => Array.from({ length: n }, (): Segment[] => []);
export function dashboard(report: Report, minimumBp: number) {
  const {
    denominator_bp: denominator,
    config: { min_length_bp: floor },
    src: { assembly },
    homozygous_snps,
    heterozygous_snps
  } = report;
  if (!Number.isSafeInteger(minimumBp) || minimumBp < floor) {
    throw Error('Minimum below the original calling threshold.');
  }
  const segments: Segment[] = [],
    chromosomes = buckets(22),
    ranges = buckets(cutoffs.length);
  const lengths = Array<number>(22).fill(0),
    ends = Array<number>(22).fill(0),
    cumulative = cutoffs.map(() => 0);
  let bp = 0,
    longest = 0;
  for (const s of report.segments) {
    const len = interval(s),
      chr = s.chromosome - 1,
      k = bin(len);
    ends[chr] = Math.max(ends[chr], s.end);
    if (len >= defaultMinimum) {
      cumulative[k] += len;
    }
    if (len < minimumBp) {
      continue;
    }
    segments.push(s);
    chromosomes[chr].push(s);
    ranges[k].push(s);
    lengths[chr] += len;
    longest = Math.max(longest, len);
    bp += len;
  }
  for (let i = cumulative.length - 2; i >= 0; i--) {
    cumulative[i] += cumulative[i + 1];
  }
  const profile = thresholds.map(({ mb }, i) => {
    const measured = floor <= cutoffs[i],
      length = measured ? cumulative[i] : 0;
    return { min: mb, bp: cutoffs[i], measured, length, share: measured ? pct(length / denominator) : 'N/M' };
  });
  const fraction = bp / denominator,
    count = segments.length,
    total = bp / MB,
    snps = homozygous_snps + heterozygous_snps;
  const bins = ranges.map((segments, i) => ({
    label: !i && floor < defaultMinimum ? `<${cutoffs[1] / MB}` : range(labels[i]),
    segments,
    count: segments.length,
    measured: floor < (cutoffs[i + 1] ?? Infinity),
    share: count ? Number(((segments.length * 100) / count).toFixed(2)) : 0
  }));
  const known = Object.hasOwn(CHR, assembly) ? CHR[assembly as keyof typeof CHR] : undefined,
    fallback = Math.max(250 * MB, ...ends);
  const rows = chromosomes.map((segments, i) => ({
    chr: i + 1,
    segments,
    length: Math.max(ends[i], known?.[i] ?? fallback) / MB,
    mb: lengths[i] / MB,
    fraction: lengths[i] / denominator,
    share: pct(lengths[i] / denominator),
    runs: segments.map(s => ({ start: (s.start - 1) / MB, mb: interval(s) / MB }))
  }));
  return {
    minimum: minimumBp / MB,
    denominator,
    assembly: known ? assembly : tr('Unknown build'),
    method: report.method,
    count,
    total,
    longest: longest / MB,
    mean: count ? total / count : 0,
    fraction,
    score: pct(fraction),
    segments,
    profile,
    bins,
    rows,
    maxChromosome: Math.max(...rows.map(r => r.length)),
    maxBin: Math.max(1, ...bins.map(b => b.count)),
    maxProfile: Math.max(1, ...profile.map(p => p.length)),
    occupied: rows.filter(r => r.runs.length).length,
    snps,
    originalCount: report.segments.length,
    originalMinimum: floor / MB,
    homo: homozygous_snps / snps,
    hetero: heterozygous_snps / snps
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
export type Inspect = (title: string, segments: Segment[], description?: string[]) => void;
