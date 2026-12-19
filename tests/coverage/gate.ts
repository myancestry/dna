import { writeFileSync } from 'node:fs';

interface Counts {
  covered: number;
  total: number;
}

export interface Metric extends Counts {
  percent: number;
  minimum: number;
  pass: boolean;
}

export type Coverage = Record<'lines' | 'branches', Metric>;
export type Layer = 'frontend' | 'backend';

export function metric({ covered, total }: Counts): Metric {
  const valid =
    Number.isSafeInteger(covered) &&
    Number.isSafeInteger(total) &&
    total > 0 &&
    covered >= 0 &&
    covered <= total;

  const percent = valid ? (100 * covered) / total : 0;

  return {
    covered,
    total,
    percent,
    minimum: 90,
    pass: valid && 10 * covered > 9 * total,
  };
}

export function requireCoverage(
  layer: Layer | 'python',
  lines: Counts,
  branches: Counts,
): void {
  const result: Coverage = {
    lines: metric(lines),
    branches: metric(branches),
  };

  for (const [key, data] of Object.entries(result)) {
    console.log(
      `${layer}: ${data.covered}/${data.total} ${key} (${data.percent.toFixed(2)}%)`,
    );

    writeFileSync(
      `coverage/${layer}/${key}.json`,
      `${JSON.stringify(data, null, 2)}\n`,
    );
  }

  if (!result.lines.pass || !result.branches.pass) {
    throw new Error(
      `${layer} requires more than 90% for both lines and branches`,
    );
  }
}
