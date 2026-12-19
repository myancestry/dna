import { minimumBp } from '../../../contracts/score.ts';
import type { Report, Segment } from './report.ts';
import type { Source } from './sources.ts';

type Message = Parameters<typeof import('../i18n/locale.ts').tr>[0];

interface Threshold {
  mb: number;
  category: Message;
  context?: {
    heading: Message;
    text: Message;
    source: Source;
  };
  meaning: Message;
  sources: readonly [
    Exclude<Source, 'founder'>,
    ...Exclude<Source, 'founder'>[],
  ];
}

export const thresholds: readonly Threshold[] = [
  {
    mb: 0.5,
    category: 'Deep ancestry',
    meaning:
      'Short runs often reflect DNA shared over many generations. The number of markers on a chip affects how many of these runs it can detect. Kirin and colleagues found runs longer than 0.5 Mb in every HGDP participant.',
    context: {
      heading: 'Founder effect',
      text: 'When a small group settles a new area, it brings only part of the original population’s genetic diversity. Descendants can inherit matching DNA from those founders through both parents, even many generations later.',
      source: 'founder',
    },
    sources: ['hgdp', 'europe'],
  },
  {
    mb: 1,
    category: 'Population history',
    meaning:
      'The difference between the ≥0.5 and ≥1 Mb scores is the share of DNA in runs at least 0.5 Mb long but shorter than 1 Mb. Kirin and colleagues found runs of 1–2 Mb in every sub-Saharan African participant.',
    context: {
      heading: 'Serial founder effects',
      text: 'As small groups settle new areas in stages, genetic diversity can fall at each step. Kirin and colleagues found that populations farther from East Africa tended to have more short runs. Individual scores cannot trace a migration.',
      source: 'serial',
    },
    sources: ['hgdp', 'worldwide'],
  },
  {
    mb: 1.5,
    category: 'Shared ancestry',
    meaning:
      'McQuillan and colleagues used this threshold to compare 21 research cohorts. In Orkney, scores at this length tracked estimates of parental relatedness from family trees. People within the same cohort still varied.',
    sources: ['europe', 'cohorts'],
  },
  {
    mb: 2,
    category: 'Historical ancestry',
    meaning:
      'This measure leaves out runs shorter than 2 Mb. In Orkney, McQuillan and colleagues found runs up to 4 Mb even in people whose parents had no recent common ancestor in their recorded family trees.',
    sources: ['europe', 'hgdp'],
  },
  {
    mb: 5,
    category: 'Recent ancestry',
    meaning:
      'Long stretches of DNA tend to break up over generations. Kirin and colleagues compared runs longer than 5 Mb to study more recent shared ancestry. A score here includes runs exactly 5 Mb long.',
    sources: ['europe', 'hgdp'],
  },
  {
    mb: 10,
    category: 'Parental relatedness',
    meaning:
      'Across 17 HGDP populations, the total length of runs longer than 10 Mb had the strongest link to family-tree estimates of relatedness. A single long run cannot identify a specific family relationship.',
    sources: ['hgdp', 'review'],
  },
] as const satisfies readonly {
  mb: number;
  category: string;
  context?: {
    heading: string;
    text: string;
    source: Source;
  };
  meaning: string;
  sources: readonly [
    Exclude<Source, 'founder'>,
    ...Exclude<Source, 'founder'>[],
  ];
}[];

export const MB = 1_000_000;
export const cutoffs: readonly number[] = minimumBp;

export const ranges = thresholds.map(({ mb }, index) => {
  const next = thresholds[index + 1]?.mb;

  return next !== undefined ? `${mb}–${next}` : `≥${mb}`;
});

export const interval = ({ start, end }: Segment): number => end - start + 1;

export function bin(length: number): number {
  let index = 0;

  while (index + 1 < cutoffs.length && length >= cutoffs[index + 1]) {
    index += 1;
  }

  return index;
}

type DirectScore = NonNullable<Report['direct']>['scores'][number];

export function directScore(
  report: Report | null,
  bp: number,
  strict = false,
): DirectScore | undefined {
  return report?.direct?.scores.find(
    (score) => score.cutoff_bp === bp && score.strict === strict,
  );
}

export function totalAt(
  report: Report | null,
  minimumMb: number,
  strict = false,
): number | null {
  if (!report || !Number.isFinite(minimumMb) || minimumMb <= 0) {
    return null;
  }

  const thresholdBp = minimumMb * MB;

  if (report.direct && !strict) {
    const score = directScore(report, thresholdBp, strict);

    return score?.total_bp ?? null;
  }

  if (report.config.min_length_bp > thresholdBp) {
    return null;
  }

  return report.segments.reduce((total, segment) => {
    const length = interval(segment);
    const qualifies = strict ? length > thresholdBp : length >= thresholdBp;

    return total + (qualifies ? length : 0);
  }, 0);
}

export function frohAt(
  report: Report | null,
  minimumMb: number,
  strict = false,
): number | null {
  if (report?.direct && !strict) {
    const score = directScore(report, minimumMb * MB, strict);

    return score?.fraction ?? null;
  }

  const sum = totalAt(report, minimumMb, strict);

  return sum === null || !report ? null : sum / report.denominator_bp;
}
