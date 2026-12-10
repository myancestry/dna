import { localize, tr } from '../i18n/locale.ts';
import { decimal, fmt, pct } from '../shared/format/numbers.ts';
import type { Dashboard } from './dashboard.ts';
import type { Group, Mean, Series } from './published-references.ts';
import type { Report } from './report.ts';
import { frohAt, MB, totalAt } from './roh.ts';

export const sampleLabel = (name: string) => name.split(' · ').map(localize).join(' · ');
export const studyLabel = ({ label, metric, minimum, strict }: Series) =>
  tr(label) +
  ' · ' +
  (metric === 'Total' ? tr('Total ROH') : metric) +
  (strict ? ' > ' : ' ≥ ') +
  decimal(minimum) +
  ' Mb';

export function personalValue(report: Report | null, { minimum, strict, metric }: Series) {
  if (metric === 'F-ROH') {
    return frohAt(report, minimum, strict);
  }
  const total = totalAt(report, minimum, strict);
  return total === null ? null : total / MB;
}

export function comparisonRows(samples: readonly Mean[], personal: number | null) {
  const rows: (Mean & { personal: boolean })[] = samples.map(r => ({ ...r, personal: false }));
  if (personal !== null) {
    rows.push({ label: 'Your genome', value: personal, personal: true });
  }
  rows.sort((a, b) => b.value - a.value || Number(b.personal) - Number(a.personal));
  const maximum = Math.max(rows[0]?.value ?? 0, 0.000001) * 1.08;
  return { rows, maximum, marker: personal === null ? null : 100 * (personal / maximum) };
}

export const formatLength = (value: number) => `${fmt(Number(value.toFixed(2)))} Mb`;

export function standing(value: number, rows: readonly { value: number }[], group: Group): string {
  const count = rows.length;
  if (!count) {
    return '';
  }
  let above = 0,
    below = 0;
  const displayed = pct(value);
  for (const row of rows) {
    if (displayed === pct(row.value)) {
      continue;
    }
    if (value > row.value) {
      above++;
    } else {
      below++;
    }
  }
  const tied = count - above - below;
  if (count === 1) {
    return tr(above ? 'Above the {0}' : below ? 'Below the {0}' : 'Equal to the {0}', tr(`${group} average`));
  }
  const noun = tr(`${group} averages`);
  if (above === below && !tied) {
    return tr('Above {0} and below {1} {2}', fmt(above), fmt(below), noun);
  }
  const n = Math.max(above, below, tied);
  const amount =
    n !== count ? tr('{0} of {1}', fmt(n), fmt(count)) : count === 2 ? tr('both') : tr('all {0}', fmt(count));
  return tr(n === tied ? 'Matches {0} {1}' : n === above ? 'Above {0} {1}' : 'Below {0} {1}', amount, noun);
}

function runSummary({ count, total, originalCount: runs }: Dashboard): string {
  if (!count) {
    return tr('No runs at this minimum');
  }
  const qualifying = count === runs ? fmt(count) : tr('{0} of {1}', fmt(count), fmt(runs));
  return `${qualifying + (runs === 1 ? tr(' run') : tr(' runs'))} · ${formatLength(total)}`;
}

export function comparisonSummary(model: Dashboard | null, study: Series, personal: number | null) {
  if (!model) {
    return tr('Published means');
  }
  return study.metric === 'F-ROH' && study.minimum === model.minimum && personal === model.fraction
    ? standing(personal, study.rows, study.group)
    : runSummary(model);
}
