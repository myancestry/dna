import { localize, tr } from '../i18n/locale.ts';
import { decimal, fmt, pct } from '../shared/format/numbers.ts';
import type { Dashboard } from './dashboard.ts';
import type { Group, Mean, Series } from './published-references.ts';
import type { Report } from './report.ts';
import { frohAt, MB, totalAt } from './roh.ts';

type ComparisonRow = Mean & {
  personal: boolean;
};

interface ComparisonRows {
  rows: ComparisonRow[];
  maximum: number;
  marker: number | null;
}

export const sampleLabel = (name: string): string =>
  name.split(' - ').map(localize).join(' - ');

export const studyLabel = ({
  label,
  metric,
  minimum,
  strict,
}: Series): string =>
  tr(label) +
  ' - ' +
  (metric === 'Total' ? tr('Total ROH') : metric) +
  (strict ? ' > ' : ' ≥ ') +
  decimal(minimum) +
  ' Mb';

export function personalValue(
  report: Report | null,
  { minimum, strict, metric }: Series,
): number | null {
  if (metric === 'F-ROH') {
    return frohAt(report, minimum, strict);
  }

  const total = totalAt(report, minimum, strict);

  return total === null ? null : total / MB;
}

export function comparisonRows(
  samples: readonly Mean[],
  personal: number | null,
): ComparisonRows {
  const rows: ComparisonRow[] = samples.map((sample) => ({
    ...sample,
    personal: false,
  }));

  if (personal !== null) {
    rows.push({
      label: 'Your genome',
      value: personal,
      personal: true,
    });
  }

  rows.sort(
    (a, b) => b.value - a.value || Number(b.personal) - Number(a.personal),
  );

  const maximum = Math.max(rows[0]?.value ?? 0, 0.000_001) * 1.08;

  return {
    rows,
    maximum,
    marker: personal === null ? null : 100 * (personal / maximum),
  };
}

export const formatLength = (value: number): string =>
  `${fmt(Number(value.toFixed(2)))} Mb`;

export function standing(
  value: number,
  rows: readonly { value: number }[],
  group: Group,
): string {
  const count = rows.length;

  if (count === 0) {
    return '';
  }

  let above = 0;
  let below = 0;

  const displayed = pct(value);

  for (const row of rows) {
    if (displayed === pct(row.value)) {
      continue;
    }

    if (value > row.value) {
      above += 1;
    } else {
      below += 1;
    }
  }

  const tied = count - above - below;

  if (count === 1) {
    let message: 'Above the {0}' | 'Below the {0}' | 'Equal to the {0}' =
      'Equal to the {0}';

    if (above > 0) {
      message = 'Above the {0}';
    } else if (below > 0) {
      message = 'Below the {0}';
    }

    return tr(message, tr(`${group} average`));
  }

  const noun = tr(`${group} averages`);

  if (above === below && tied === 0) {
    return tr('Above {0} and below {1} {2}', fmt(above), fmt(below), noun);
  }

  const majority = Math.max(above, below, tied);

  let amount: string;

  if (majority !== count) {
    amount = tr('{0} of {1}', fmt(majority), fmt(count));
  } else if (count === 2) {
    amount = tr('both');
  } else {
    amount = tr('all {0}', fmt(count));
  }

  if (majority === tied) {
    return tr('Matches {0} {1}', amount, noun);
  }

  if (majority === above) {
    return tr('Above {0} {1}', amount, noun);
  }

  return tr('Below {0} {1}', amount, noun);
}

function runSummary({ count, total, originalCount: runs }: Dashboard): string {
  if (count === 0) {
    return tr('No runs at this minimum');
  }

  const qualifying =
    count === runs ? fmt(count) : tr('{0} of {1}', fmt(count), fmt(runs));

  const unit = runs === 1 ? tr(' run') : tr(' runs');

  return `${qualifying}${unit} - ${formatLength(total)}`;
}

export function comparisonSummary(
  model: Dashboard | null,
  study: Series,
  personal: number | null,
): string {
  if (!model) {
    return tr('Published means');
  }

  return study.metric === 'F-ROH' &&
    study.minimum === model.minimum &&
    personal === model.fraction
    ? standing(personal, study.rows, study.group)
    : runSummary(model);
}
