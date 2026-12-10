import { sampleLabel } from '../domain/comparison';
import type { Dashboard } from '../domain/dashboard';
import type { Series } from '../domain/published-references';
import type { Report, Segment } from '../domain/report';
import { interval } from '../domain/roh';
import { sources as papers } from '../domain/sources';
import { localize, tr } from '../i18n/locale';
import { fmt, mb, pct } from '../shared/format/numbers';
import type { Detail } from '../shared/ui/detail';

function detail(title: string, notes: string[] = [], headers: string[] = [], rows: string[][] = []) {
  return { title, notes, headers, rows } satisfies Detail;
}
export function inspect(title: string, segments: Segment[], notes: string[] = []) {
  return detail(
    `${title} · ${fmt(segments.length)}`,
    notes,
    ['Chr', tr('Start (bp)'), tr('End (bp)'), tr('Length'), 'SNPs'],
    segments.map(s => [
      String(s.chromosome),
      fmt(s.start),
      fmt(s.end),
      mb(interval(s)),
      s.marker_count ? fmt(s.marker_count) : '—'
    ])
  );
}
export function contributions(model: Dashboard) {
  return detail(
    tr('F-ROH by chromosome'),
    [
      tr(
        'Each chromosome contributes to the same {0} denominator. Together they account for {1} of the analysed genome.',
        mb(model.denominator),
        model.score
      )
    ],
    ['Chr', tr('Runs'), tr('Length'), 'F-ROH'],
    model.rows.map(r => [String(r.chr), fmt(r.runs.length), mb(r.mb * 1e6), r.share])
  );
}
export function guide(sourceUrl?: string): Detail {
  return {
    sourceUrl,
    ...detail(tr('Reading your report'), [
      tr(
        'This report looks within one genome. It does not match relatives. A run of homozygosity (ROH) is a stretch of DNA with matching copies at the tested markers. F-ROH divides the total length of qualifying runs by the analysis denominator.'
      ),
      tr(
        'Select a minimum length to update the summary, run groups, map and PDF. The genotype counts always cover the original report.'
      ),
      tr(
        'The pie counts each run once. Each range includes its lower endpoint and excludes its upper endpoint. Select a slice to highlight its bar. Select a bar for individual segments.'
      ),
      tr('Compare uses the published length thresholds for each study.'),
      tr(
        'Processing stays in this browser. The PDF contains personal genetic results. Save it somewhere private.'
      )
    ])
  };
}
export function qc(report: Report) {
  return detail(
    tr('Quality control'),
    [],
    [tr('Statistic'), tr('Value')],
    [
      [tr('Homozygous SNPs'), fmt(report.homozygous_snps)],
      [tr('Heterozygous SNPs'), fmt(report.heterozygous_snps)],
      [tr('Analysis denominator'), mb(report.denominator_bp)],
      [tr('Method'), report.method],
      ...Object.entries(report.import ?? {}).map(([k, v]) => [
        localize(k.replaceAll('_', ' ')),
        typeof v === 'number' ? fmt(v) : String(v)
      ])
    ]
  );
}
export function sources(series: Series) {
  const paper = papers[series.source];
  const extra = series.rows[0]?.n ? ['n'] : series.rows[0]?.sd !== undefined ? ['SD (Mb)'] : [];
  return detail(
    tr('Reference statistics'),
    [
      `${paper.author} · ${paper.title}. DOI ${paper.doi}`,
      tr(series.note),
      tr(
        'Marker panels and methods differ. These sample means cannot establish a national average, ancestry or a personal percentile.'
      )
    ],
    [tr('Sample'), series.metric === 'Total' ? tr('Mean total (Mb)') : tr('Mean F-ROH'), ...extra],
    series.rows.map(r => [
      sampleLabel(r.label),
      series.metric === 'Total' ? fmt(r.value) : pct(r.value),
      ...(r.n ? [fmt(r.n)] : r.sd !== undefined ? [fmt(r.sd)] : [])
    ])
  );
}
