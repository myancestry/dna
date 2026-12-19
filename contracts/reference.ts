export interface BenchmarkRow {
  scope: string;
  label: string;
  bp: number;
  strict: boolean;
  n: number;
  value: number;
  flagged?: boolean;
}

export interface Experiment {
  id: string;
  title: string;
  cohort: number;
  upstream: string;
  recipe: string;
  version: string;
  config: Record<string, number>;
  checksum: string;
  rows: BenchmarkRow[];
}
