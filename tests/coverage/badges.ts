import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Coverage, type Layer, type Metric, metric } from './gate.ts';

function percentage(value: Metric): string {
  const { pass, percent } = metric(value);

  if (!pass || !value.pass || percent !== value.percent) {
    throw new Error('Cannot display invalid or failing coverage');
  }

  return `${percent.toFixed(2)}%`;
}

function badge(label: string, coverage: Coverage): string {
  const lines = `${percentage(coverage.lines)} lines`;
  const branches = `${percentage(coverage.branches)} branches`;
  const title = `${label} coverage, ${lines}, ${branches}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="276" height="24" viewBox="0 0 276 24" role="img" aria-label="${title}">
  <title>${title}</title>
  <rect width="276" height="24" rx="4" fill="#006574"/>
  <path d="M4 0H76V24H4Q0 24 0 20V4Q0 0 4 0Z" fill="#0b343b"/>
  <path d="M164.5 5v14" stroke="#63bbb8"/>
  <g fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle">
    <text x="38" y="16" font-weight="bold">${label}</text>
    <text x="120" y="16">${lines}</text>
    <text x="220" y="16">${branches}</text>
  </g>
</svg>
`;
}

export function writeBadges(
  { frontend, backend }: Record<Layer, Coverage>,
  directory = 'badges',
): void {
  const images = {
    frontend: badge('Frontend', frontend),
    backend: badge('Backend', backend),
  };

  mkdirSync(directory, { recursive: true });

  for (const [layer, svg] of Object.entries(images)) {
    writeFileSync(join(directory, `${layer}.svg`), svg);
  }
}
