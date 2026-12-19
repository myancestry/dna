import type { Experiment } from '../../../../contracts/reference.ts';
import source from '../../domain/experiments.json';
import type { DirectResult } from '../../domain/report.ts';
import { decimal, fmt } from '../../shared/format/numbers.ts';

export type {
  BenchmarkRow,
  Experiment,
} from '../../../../contracts/reference.ts';

export type Result = DirectResult;

export const experiments: Experiment[] = source;
export const originalId = 'hgdp650k-original';

export const title = (experiment: Experiment): string =>
  `${experiment.title} - n = ${fmt(experiment.cohort)}`;

export const rule = (bp: number): string => `≥ ${decimal(bp / 1_000_000)} Mb`;
