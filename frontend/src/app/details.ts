import { sampleLabel } from '../domain/comparison.ts';
import type { Dashboard } from '../domain/dashboard.ts';
import type { Series } from '../domain/published-references.ts';
import type { Report, Segment } from '../domain/report.ts';
import { interval } from '../domain/roh.ts';
import { sources as papers } from '../domain/sources.ts';
import { localize, tr } from '../i18n/locale.ts';
import { fmt, mb, pct } from '../shared/format/numbers.ts';
import type { Detail } from '../shared/ui/detail.ts';

function detail(
  title: string,
  notes: string[] = [],
  headers: string[] = [],
  rows: string[][] = [],
): Detail {
  return { title, notes, headers, rows } satisfies Detail;
}

export function inspect(
  title: string,
  segments: Segment[],
  notes: string[] = [],
): Detail {
  return detail(
    `${title} - ${fmt(segments.length)}`,
    notes,
    ['Chr', tr('Start (bp)'), tr('End (bp)'), tr('Length'), 'SNPs'],
    segments.map((segment) => [
      fmt(segment.chromosome),
      fmt(segment.start),
      fmt(segment.end),
      mb(interval(segment)),
      segment.marker_count ? fmt(segment.marker_count) : '—',
    ]),
  );
}

export function contributions(model: Dashboard): Detail {
  return detail(
    tr('F-ROH by chromosome'),
    [
      tr(
        'Each chromosome contributes to the same {0} denominator. Together they account for {1} of the analysed genome.',
        mb(model.denominator),
        model.score,
      ),
    ],
    ['Chr', tr('Runs'), tr('Length'), 'F-ROH'],
    model.rows.map((row) => [
      fmt(row.chr),
      fmt(row.runs.length),
      mb(row.mb * 1_000_000),
      row.share,
    ]),
  );
}

export function guide(sourceUrl?: string): Detail {
  return {
    sourceUrl,
    ...detail(tr('Reading your report'), [
      tr(
        'This report looks within one genome. It does not match relatives. A run of homozygosity (ROH) is a stretch of DNA with matching copies at the tested markers. F-ROH divides the total length of qualifying runs by the analysis denominator.',
      ),
      tr(
        'Select a minimum length to update the summary, run groups, map and PDF. The genotype counts always cover the original report.',
      ),
      tr(
        'The pie counts each run once. Each range includes its lower endpoint and excludes its upper endpoint. Select a slice to highlight its bar. Select a bar for individual segments.',
      ),
      tr(
        'The HGDP comparison applies the same run criteria to this kit and 1,043 reference samples. Published means retain the definitions used in each paper.',
      ),
      tr(
        'Processing stays in this browser. The PDF contains personal genetic results. Save it somewhere private.',
      ),
    ]),
  };
}

export function qc(report: Report): Detail {
  return detail(
    tr('Quality control'),
    report.direct
      ? [
          tr(
            'For the kit and HGDP, runs require at least 100 SNPs (DNA markers) with no gap over 1 Mb.',
          ),
          tr(
            'F-ROH is the fraction of measured DNA in qualifying runs. Each autosome spans its first to last called marker. Chips can differ in how many short runs they detect.',
          ),
          ...(report.segments.length === 0
            ? [tr('No qualifying runs were detected among the measured SNPs.')]
            : []),
        ]
      : [],
    [tr('Statistic'), tr('Value')],
    [
      [tr('Homozygous SNPs'), fmt(report.homozygous_snps)],
      [tr('Heterozygous SNPs'), fmt(report.heterozygous_snps)],
      [tr('Analysis denominator'), mb(report.denominator_bp)],
      [tr('Method'), report.method],
      ...Object.entries(report.import ?? {}).map(([key, value]) => [
        localize(key.replaceAll('_', ' ')),
        typeof value === 'number' ? fmt(value) : String(value),
      ]),
    ],
  );
}

export function sources(series: Series): Detail {
  const paper = papers[series.source];
  const first = series.rows[0];

  const extra: string[] = [];

  if (first?.n) {
    extra.push('n');
  } else if (first?.sd !== undefined) {
    extra.push('SD (Mb)');
  }

  return detail(
    tr('Reference statistics'),
    [
      `${paper.author} - ${paper.title}. DOI ${paper.doi}`,
      tr(series.note),
      ...(series.source === 'hgdp'
        ? [
            tr(
              'Kirin et al. required 50 markers per run and allowed gaps up to 100 kb. The HGDP comparison applies a 100-marker minimum and a 1 Mb gap limit to both the kit and the reference samples.',
            ),
            series.metric === 'Total'
              ? tr(
                  'The mean is the total length of qualifying runs per person. The standard deviation (SD) describes how much that length varies between people.',
                )
              : tr(
                  'The paper used a fixed genome length. The kit score uses the chromosome spans measured in the kit. These percentages can differ even for the same person.',
                ),
          ]
        : []),
      tr(
        'Marker panels and methods differ. These sample means cannot establish a national average, ancestry or a personal percentile.',
      ),
    ],
    [
      tr('Sample'),
      series.metric === 'Total' ? tr('Mean total (Mb)') : tr('Mean F-ROH'),
      ...extra,
    ],
    series.rows.map((row) => {
      const values = [
        sampleLabel(row.label),
        series.metric === 'Total' ? fmt(row.value) : pct(row.value),
      ];

      if (row.n) {
        values.push(fmt(row.n));
      } else if (row.sd !== undefined) {
        values.push(fmt(row.sd));
      }

      return values;
    }),
  );
}
