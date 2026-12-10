import * as v from 'valibot';
import type { CHR } from './chromosome-lengths.ts';
import { interval } from './roh.ts';

const uint = v.pipe(v.number(), v.safeInteger(), v.minValue(0));
const positive = v.pipe(uint, v.minValue(1));
const position = v.pipe(positive, v.maxValue(0xffffffff));
const fraction = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const hash = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));
const revision = v.optional(v.pipe(v.string(), v.regex(/^[a-f0-9]{40}$/)));
const config = v.object({
  min_snps: positive,
  min_length_bp: positive,
  max_gap_bp: positive,
  max_heterozygous: uint,
  max_density_bp_per_snp: positive,
  window_snps: positive
});
const segment = v.object({
  chromosome: v.pipe(positive, v.maxValue(22)),
  start: position,
  end: position,
  marker_count: v.nullish(positive)
});
const report = v.object({
  method: v.picklist(['native', 'plink']),
  config,
  engine_revision: revision,
  upstream_revision: revision,
  roh_maf_min: v.optional(v.pipe(fraction, v.maxValue(0.5))),
  engine_version: v.optional(v.string()),
  synthetic_demo: v.optional(v.boolean()),
  marker_panel_sha256: v.optional(hash),
  import: v.optional(v.record(v.string(), v.unknown())),
  src: v.object({
    assembly: v.string(),
    format: v.optional(v.string()),
    notes: v.optional(v.array(v.string()))
  }),
  denominator: v.variant('kind', [
    v.object({ kind: v.literal('observed_span') }),
    v.object({ kind: v.literal('provided'), length_bp: positive })
  ]),
  denominator_bp: positive,
  total_roh_bp: uint,
  f_roh: fraction,
  homozygous_snps: uint,
  heterozygous_snps: uint,
  segments: v.array(segment)
});
export type Segment = v.InferOutput<typeof segment>;
export type Report = v.InferOutput<typeof report>;
export type Assembly = 'auto' | keyof typeof CHR;

export function validate(input: unknown): Report {
  if (!v.is(report, input)) {
    throw Error('Not a valid DNA Kit analysis JSON report.');
  }
  if (input.synthetic_demo) {
    throw Error('Synthetic demonstration reports are not supported.');
  }
  const { segments, denominator, denominator_bp, total_roh_bp, f_roh, homozygous_snps, heterozygous_snps } =
    input;
  const count = homozygous_snps + heterozygous_snps;
  if (
    !count ||
    !Number.isSafeInteger(count) ||
    (denominator.kind === 'provided' && denominator.length_bp !== denominator_bp)
  ) {
    throw Error('Not a valid DNA Kit analysis JSON report.');
  }
  let sum = 0,
    previous: Segment | undefined;
  for (const s of [...segments].sort((a, b) => a.chromosome - b.chromosome || a.start - b.start)) {
    if (s.end < s.start || (s.chromosome === previous?.chromosome && s.start <= previous.end)) {
      throw Error('Invalid or overlapping ROH coordinates.');
    }
    sum += interval(s);
    previous = s;
  }
  if (sum !== total_roh_bp || sum > denominator_bp || Math.abs(f_roh - sum / denominator_bp) > 1e-8) {
    throw Error('Inconsistent ROH lengths or denominator in report.');
  }
  return input;
}
