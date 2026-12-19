import type { Source } from './sources.ts';

export const publishedRegions = [
  {
    label: 'Indigenous American',
    overHalfMb: 0.172,
    overFiveMb: 0.0393,
    halfMb: 460,
    halfSd: 171,
    fiveMb: 105,
    fiveSd: 97.3,
  },
  {
    label: 'Oceania',
    overHalfMb: 0.117,
    overFiveMb: 0.0041,
    halfMb: 314,
    halfSd: 41.9,
    fiveMb: 10.9,
    fiveSd: 15.5,
  },
  {
    label: 'Central / South Asia',
    overHalfMb: 0.06,
    overFiveMb: 0.0151,
    halfMb: 160,
    halfSd: 96.7,
    fiveMb: 40.5,
    fiveSd: 58.1,
  },
  {
    label: 'West Asia',
    overHalfMb: 0.059,
    overFiveMb: 0.0143,
    halfMb: 158,
    halfSd: 85.4,
    fiveMb: 38.4,
    fiveSd: 50.6,
  },
  {
    label: 'East Asia',
    overHalfMb: 0.053,
    overFiveMb: 0.002,
    halfMb: 143,
    halfSd: 31.4,
    fiveMb: 5.5,
    fiveSd: 14.1,
  },
  {
    label: 'Europe',
    overHalfMb: 0.046,
    overFiveMb: 0.0021,
    halfMb: 124,
    halfSd: 31.3,
    fiveMb: 5.5,
    fiveSd: 16.9,
  },
  {
    label: 'Africa',
    overHalfMb: 0.024,
    overFiveMb: 0.0029,
    halfMb: 64,
    halfSd: 30.2,
    fiveMb: 7.7,
    fiveSd: 13.6,
  },
] as const;

export const publishedCohorts = [
  { label: 'Croatia - Korčula', value: 0.0127, n: 866 },
  { label: 'Croatia - Split', value: 0.0065, n: 499 },
  { label: 'Croatia - Vis', value: 0.0094, n: 778 },
  { label: 'Estonia - EGCUT', value: 0.0056, n: 2_395 },
  { label: 'Netherlands - ERF', value: 0.0112, n: 789 },
  { label: 'Finland - FINRISK', value: 0.0079, n: 1_884 },
  { label: 'Finland - HBCS', value: 0.0063, n: 1_721 },
  { label: 'Finland - H2000', value: 0.0084, n: 2_101 },
  { label: 'Italy - INGI-CARL', value: 0.0078, n: 430 },
  { label: 'Italy - INGI-FVG', value: 0.0149, n: 961 },
  { label: 'Italy - INGI-VB', value: 0.0076, n: 1_661 },
  { label: 'Scotland - LBC1921', value: 0.003, n: 512 },
  { label: 'Scotland - LBC1936', value: 0.0026, n: 1_005 },
  { label: 'Italy - MICROS', value: 0.0093, n: 1_079 },
  { label: 'Finland - NFBC1966', value: 0.0102, n: 4_988 },
  { label: 'Sweden - NSPHS', value: 0.0283, n: 638 },
  { label: 'Scotland - ORCADES', value: 0.0081, n: 697 },
  { label: 'Australia - QIMR', value: 0.0022, n: 3_925 },
  { label: 'Netherlands - RS', value: 0.0029, n: 5_737 },
  { label: 'Scotland - SOCCS', value: 0.003, n: 842 },
  { label: 'Finland - YFS', value: 0.0081, n: 2_437 },
] as const;

const europeanSamples = [
  { label: 'Dalmatia - Endogamous', value: 0.013, mb: 35 },
  { label: 'Orkney - Endogamous', value: 0.011, mb: 28 },
  { label: 'Croatia', value: 0.007, mb: 18 },
  { label: 'Dalmatia - Mixed', value: 0.006, mb: 15 },
  { label: 'Orkney - Mixed', value: 0.005, mb: 14 },
  { label: 'Utah - CEU', value: 0.003, mb: 8 },
  { label: 'Scotland', value: 0.003, mb: 7 },
  { label: 'Orkney - Half', value: 0.002, mb: 6 },
];

export interface Mean {
  label: string;
  value: number;
  n?: number;
  sd?: number;
}

type Publication = 'hgdp' | 'cohorts' | 'europe';

type PublicationDetails = {
  label: 'Global' | '21 cohorts' | '8 samples';
  group: 'regional' | 'cohort' | 'sample';
  strict: boolean;
  note: Parameters<typeof import('../i18n/locale.ts').tr>[0];
};

export const publications: Record<Publication, PublicationDetails> = {
  hgdp: {
    label: 'Global',
    group: 'regional',
    strict: true,
    note: 'Table 1 covers 1,043 people from 51 HGDP populations. The denominator is 2,682.410 Mb. SD describes variation in total run length.',
  },
  cohorts: {
    label: '21 cohorts',
    group: 'cohort',
    strict: false,
    note: 'Figure 1A reports mean F-ROH. Table 1 gives the sample sizes (n) for these 21 research cohorts.',
  },
  europe: {
    label: '8 samples',
    group: 'sample',
    strict: false,
    note: 'Figure 6 and its discussion report rounded means from European and European-descent samples. The denominator is 2,673.768 Mb.',
  },
} as const satisfies Partial<
  Record<
    Source,
    { label: string; group: string; strict: boolean; note: string }
  >
>;

export type Group = (typeof publications)[Publication]['group'];

type Metric = 'F-ROH' | 'Total';

function series(
  source: Publication,
  minimum: number,
  metric: Metric,
  rows: readonly Mean[],
): Series {
  return { source, minimum, metric, rows, ...publications[source] };
}

export type Series = PublicationDetails & {
  source: Publication;
  minimum: number;
  metric: Metric;
  rows: readonly Mean[];
};

function regions(minimum: 0.5 | 5, metric: Metric): Series {
  const high = minimum === 5;

  return series(
    'hgdp',
    minimum,
    metric,
    publishedRegions.map((region) =>
      metric === 'F-ROH'
        ? {
            label: region.label,
            value: high ? region.overFiveMb : region.overHalfMb,
          }
        : {
            label: region.label,
            value: high ? region.fiveMb : region.halfMb,
            sd: high ? region.fiveSd : region.halfSd,
          },
    ),
  );
}

export const studies = {
  overFiveMb: regions(5, 'F-ROH'),
  overHalfMb: regions(0.5, 'F-ROH'),
  overOneHalfMb: series('cohorts', 1.5, 'F-ROH', publishedCohorts),
  europe: series('europe', 1.5, 'F-ROH', europeanSamples),
  lengthFive: regions(5, 'Total'),
  lengthHalf: regions(0.5, 'Total'),
  lengthEurope: series(
    'europe',
    1.5,
    'Total',
    europeanSamples.map((sample) => ({
      label: sample.label,
      value: sample.mb,
    })),
  ),
};

export type StudyId = keyof typeof studies;

export const studyIds = Object.keys(studies) as StudyId[];

export const defaultStudy = (minimum: number): StudyId =>
  studyIds.find(
    (id) =>
      !studies[id].strict &&
      studies[id].metric === 'F-ROH' &&
      studies[id].minimum === minimum,
  ) ?? 'overOneHalfMb';
