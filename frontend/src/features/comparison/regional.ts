import { cutoffs } from '../../domain/roh.ts';
import type { BenchmarkRow, Result } from './experiment.ts';

export interface ChartEntry {
  label: string;
  value: number;
  n?: number;
  flagged: boolean;
  kind: 'personal' | 'pooled' | 'group';
}

export function comparisonGroups(
  rows: readonly BenchmarkRow[],
  bp: number,
  scope: string,
): ChartEntry[] {
  const selected = new Map<string, BenchmarkRow>();
  const screened = new Map<string, number>();

  for (const row of rows) {
    if (
      row.strict ||
      row.bp !== bp ||
      (row.scope !== scope && row.scope !== `research_${scope}`)
    ) {
      continue;
    }

    const prior = selected.get(row.label);

    if (row.scope === scope) {
      screened.set(row.label, Math.max(screened.get(row.label) ?? 0, row.n));
    }

    if (
      !prior ||
      row.n > prior.n ||
      (row.n === prior.n && row.scope !== scope)
    ) {
      selected.set(row.label, row);
    }
  }

  const groups: ChartEntry[] = [];
  const global = scope === 'global';

  for (const row of selected.values()) {
    let label = row.label;

    if (global) {
      label = 'All samples';
    } else if (scope !== 'cohort') {
      label = row.label.replaceAll('_', ' ');
    }

    groups.push({
      label,
      value: row.value,
      n: row.n,
      flagged: Boolean(row.flagged) || (screened.get(row.label) ?? 0) < row.n,
      kind: global ? 'pooled' : 'group',
    });
  }

  return groups.sort(
    (a, b) => b.value - a.value || a.label.localeCompare(b.label),
  );
}

export interface ComparisonLine {
  kind: ChartEntry['kind'];
  label: string;
  count: number | null;
  cells: (ChartEntry | null)[];
}

export function comparisonLines(
  rows: readonly BenchmarkRow[],
  scope: string,
  selected: number,
  kit?: Result,
): ComparisonLine[] {
  const lines = new Map<string, ComparisonLine>();

  for (const [index, bp] of cutoffs.entries()) {
    const column = comparisonGroups(rows, bp, scope);

    if (scope !== 'cohort') {
      column.push(...comparisonGroups(rows, bp, 'global'));
    }

    const score = kit?.scores.find(
      (score) => score.cutoff_bp === bp && !score.strict,
    );

    if (score) {
      column.push({
        label: 'Your kit',
        kind: 'personal',
        flagged: Boolean(score.flagged),
        value: score.fraction,
      });
    }

    for (const cell of column) {
      const id = `${cell.kind}-${cell.label}`;
      let line = lines.get(id);

      if (!line) {
        line = {
          kind: cell.kind,
          label: cell.label,
          count: cell.n ?? null,
          cells: Array.from({ length: cutoffs.length }, () => null),
        };

        lines.set(id, line);
      }

      if (line.count !== cell.n) {
        line.count = null;
      }

      line.cells[index] = cell;
    }
  }

  const index = cutoffs.indexOf(selected);
  const rank = { personal: 0, pooled: 1, group: 2 };

  return [...lines.values()].sort(
    (a, b) =>
      (b.cells[index]?.value ?? -1) - (a.cells[index]?.value ?? -1) ||
      rank[a.kind] - rank[b.kind] ||
      a.label.localeCompare(b.label),
  );
}

export function closestGroup(
  groups: readonly ChartEntry[],
  value: number,
): ChartEntry | undefined {
  let best: ChartEntry | undefined;
  let distance = Number.POSITIVE_INFINITY;

  for (const row of groups) {
    if (row.kind !== 'group') {
      continue;
    }

    const gap = Math.abs(row.value - value);

    if (
      gap < distance ||
      (gap === distance && best && row.label < best.label)
    ) {
      best = row;
      distance = gap;
    }
  }

  return best;
}

export function regionalHighlight(
  rows: readonly BenchmarkRow[],
  bp: number,
  fraction: number,
): {
  nearest: ChartEntry | undefined;
  pooled: ChartEntry | undefined;
} {
  return {
    nearest: closestGroup(comparisonGroups(rows, bp, 'region'), fraction),
    pooled: comparisonGroups(rows, bp, 'global')[0],
  };
}
