<script lang="ts">
  import { comparisonSummary, personalValue, studyLabel } from '../../domain/comparison';
  import type { Dashboard } from '../../domain/dashboard';
  import {
    defaultStudy,
    type Series,
    type StudyId,
    studies,
    studyIds
  } from '../../domain/published-references';
  import type { Report } from '../../domain/report';
  import { cutoffs, directScore, MB } from '../../domain/roh';
  import { isEnglish } from '../../i18n/languages';
  import { locale, localize, tr } from '../../i18n/locale';
  import { decimal, detailedPct, fmt, pct } from '../../shared/format/numbers';
  import Citation from '../../shared/ui/Citation.svelte';
  import DetailDialog from '../../shared/ui/DetailDialog.svelte';
  import Modal from '../../shared/ui/Modal.svelte';
  import ExperimentChart from './ExperimentChart.svelte';
  import { type Experiment, experiments, title } from './experiment';
  import { regionalHighlight } from './regional';
  import StudyChart from './StudyChart.svelte';

  interface Props {
    report: Report | null;
    model: Dashboard | null;
    wide: boolean;
    visible: boolean;
    minimumBp: number;
    onMinimum: (bp: number) => void;
    onSources: (study: Series) => void;
  }

  let { report, model, wide, visible, minimumBp, onMinimum, onSources }: Props = $props();

  let dialog = $state<Modal>();
  const minimum = $derived(minimumBp / MB);
  let opening = $state(0);
  let picked = $derived<string | undefined>(
    report?.direct && !wide && visible ? report.direct.id : undefined
  );
  const selection = $derived(picked ?? report?.direct?.id ?? defaultStudy(minimum));

  function chooseReference(id: string): void {
    picked = id;
    const publication = studies[id as StudyId];
    if (publication) {
      onMinimum(publication.minimum * MB);
    }
  }

  function openComparison(): void {
    if (report?.direct) {
      picked = report.direct.id;
    }
    opening += 1;
    dialog?.open();
  }

  const options = experiments;
  const primary = $derived(options.find(entry => entry.id === report?.direct?.id));
  const selectedScore = $derived(directScore(report, minimumBp));
  const highlight = $derived(
    primary && selectedScore && primary.checksum === report?.direct?.reference_sha256
      ? regionalHighlight(primary.rows, minimumBp, selectedScore.fraction)
      : undefined
  );

  function regionalSummary(personal: number, group: { label: string; value: number }): string {
    const average = pct(group.value);
    const direction = pct(personal) === average ? 'Matches' : personal > group.value ? 'Above' : 'Below';
    if (!isEnglish(locale.current.language)) {
      const label =
        direction === 'Matches'
          ? tr('Matches the average')
          : direction === 'Above'
            ? tr('Above average')
            : tr('Below average');
      return `${localize(group.label)} - ${label} (${average})`;
    }
    const article = ['Americas', 'Middle East'].includes(group.label) ? 'the ' : '';
    return `${direction} the ${average} average for ${article}${group.label}.`;
  }

  const experiment = $derived(options.find(entry => entry.id === selection));
  const study = $derived(studies[selection as StudyId] ?? studies[defaultStudy(minimum)]);

  let method: DetailDialog;

  function openMethod(reference: Experiment): void {
    method.open({
      title: title(reference),
      citations: ['hgdp', 'panel'],
      notes: [
        tr(
          'Kirin et al. (2010) studied runs of homozygosity in 1,043 people from 51 Human Genome Diversity Project (HGDP) populations. These charts show a new analysis of the HGDP 650K data.'
        ),
        tr(
          'F-ROH is the share of the measured genome in runs at least as long as the selected minimum. Your kit and each HGDP sample use the same rules.'
        ),
        tr(
          'Kirin and colleagues required at least 50 DNA markers per run and allowed gaps up to 100 kb. This analysis requires 100 markers and allows gaps up to 1 Mb. These choices can change which runs qualify.'
        ),
        tr(
          'The study divided run length by a fixed 2,682.410 Mb, excluding centromeres. Here the denominator is the sum of each chromosome’s span from its first to its last measured marker. Different chips can detect different runs, especially short ones.'
        ),
        tr(
          '“All samples” averages the 1,043 HGDP scores, including zeros. Each person has equal weight. The kit is excluded. A score of 3% is 1 percentage point (pp) above a 2% mean.'
        ),
        tr(
          'For each minimum length, the summary shows the closest regional average. Similar scores cannot establish ancestry or kinship.'
        )
      ],
      headers: [tr('Measure'), tr('Comparison')],
      rows: [
        [tr('ROH study'), `Kirin et al. (2010) - ${tr('Table 1 and Methods')}`],
        [tr('Study DOI'), '10.1371/journal.pone.0013996'],
        [tr('Genotyping study'), 'Li et al. (2008) - HGDP'],
        [tr('Genotypes'), 'Manica - Zenodo 10.5281/zenodo.17375732'],
        [tr('Region labels'), 'Manica - Zenodo 10.5281/zenodo.15582364'],
        [tr('Chromosomes'), tr('Autosomes 1–22')],
        [tr('Run length'), `≥ ${cutoffs.map(bp => decimal(bp / MB)).join(' - ')} Mb`],
        [tr('Minimum per run'), '100 SNPs'],
        [tr('Average spacing'), tr('At most 50 kb per marker')],
        [tr('Largest gap'), tr('1 Mb between successive markers')],
        [tr('Window'), tr('50 markers')],
        [tr('Heterozygous calls'), tr('At most one per run and one per window')],
        [tr('Software'), `PLINK ${reference.version}`]
      ]
    });
  }

  const result = $derived(
    experiment && report?.direct?.reference_sha256 === experiment.checksum ? report.direct : undefined
  );
  const personal = $derived(experiment ? null : personalValue(report, study));
  const summary = $derived(experiment ? title(experiment) : comparisonSummary(model, study, personal));
  const metric = $derived(`F-ROH ≥ ${decimal(minimum)} Mb`);
</script>

{#if wide}
  <section id="compare" aria-labelledby="compare-title">
    <div class="row">
      <h2 id="compare-title">{tr('Compare')}</h2>
      {#if model && highlight?.nearest}
        <span class="compare-score">
          {tr('Your score')} <strong dir="ltr">{model.score}{model.flagged ? '*' : ''}</strong>
        </span>
      {:else}
        <svg class="icon" aria-hidden="true">
          <use href="#globe" />
        </svg>
      {/if}
    </div>
    <div class="compare-summary" aria-live="polite">
      {#if model && highlight?.nearest}
        <p class="featured-gap">
          {regionalSummary(model.fraction, highlight.nearest)}
        </p>
        {@render allSamples(minimumBp, false)}
      {:else}
        {#if model && (!experiment || result)}
          <div>
            <strong>{model.score}</strong>
            <span>{metric}</span>
          </div>
        {/if}
        <p>{summary}</p>
      {/if}
    </div>
    <button type="button" class="plain link" onclick={openComparison}>
      {tr('Compare results')}
      <svg class="icon" aria-hidden="true">
        <use href="#right" />
      </svg>
    </button>
  </section>
  <Modal bind:this={dialog} title={tr('Compare results')} icon="globe" width={970}>
    {#key opening}
      {@render chart()}
    {/key}
  </Modal>
{:else if visible}
  <section id="compare" aria-label={tr('Compare results')}>
    {@render chart()}
  </section>
{/if}

{#snippet allSamples(bp: number, precise: boolean)}
  {const pool = $derived(highlight?.pooled)}
  {#if pool?.n}
    {const avg = $derived(precise ? detailedPct(pool.value) : pct(pool.value))}
    <p class="pool-stat">
      {#if isEnglish(locale.current.language)}
        All {fmt(pool.n)} HGDP samples average <b>{avg}</b> at ≥{decimal(bp / MB)} Mb.
      {:else}
        <bdi dir="ltr">HGDP ({fmt(pool.n)})</bdi> - {tr('Average')} <b dir="ltr">{avg}</b> -
        <bdi dir="ltr">≥{decimal(bp / MB)} Mb</bdi>
      {/if}
    </p>
  {/if}
{/snippet}

{#snippet compactGap(bp: number)}
  {const pick = $derived(highlight?.nearest)}
  {const value = $derived(selectedScore)}
  {#if pick && value}
    <div class="mobile-summary" aria-live="polite">
      <p class="inline-standing mobile-gap">
        <strong><bdi dir="ltr">{detailedPct(value.fraction)}</bdi>{value.flagged ? '*' : ''}</strong>
        <span>
          - {isEnglish(locale.current.language)
            ? `${pick.label.replace(' and ', ' & ')} average`
            : `${localize(pick.label)} ${tr('Average')}`} <bdi dir="ltr">{detailedPct(pick.value)}</bdi>
        </span>
      </p>
      {@render allSamples(bp, true)}
    </div>
  {/if}
{/snippet}

{#snippet referenceMenu()}
  <select
    class="reference-mode"
    aria-label={tr('Reference dataset and ROH threshold')}
    value={selection}
    onchange={event => chooseReference(event.currentTarget.value)}>
    <optgroup label={tr('Published means')}>
      {#each studyIds as id}
        <option value={id}>{studyLabel(studies[id])}</option>
      {/each}
    </optgroup>
    <optgroup label={tr('Direct comparison')}>
      {#each experiments as entry}
        <option value={entry.id}>{title(entry)}</option>
      {/each}
    </optgroup>
  </select>
{/snippet}

{#snippet chart()}
  <div class="comparison">
    {#if wide || !experiment}
      <div class="row comparison-tools">
        {@render referenceMenu()}
        {#if experiment}
          {const current = $derived(experiment)}
          <button type="button" class="text-button" onclick={() => openMethod(current)}>
            {tr('Method')}
          </button>
        {:else}
          <button type="button" class="text-button" onclick={() => onSources(study)}>
            {tr('Sources')}
          </button>
        {/if}
      </div>
    {/if}
    {#if !wide && model && !experiment}
      <p class="inline-standing" aria-live="polite">
        <strong>{model.score} - {metric}</strong> <span>{summary}</span>
      </p>
    {/if}
    {#if experiment}
      {const current = $derived(experiment)}
      {#key experiment.id}
        <ExperimentChart
          {experiment}
          dataset={wide ? undefined : referenceMenu}
          onMethod={() => openMethod(current)}
          compactGap={!wide && result ? compactGap : undefined}
          {result}
          hasReport={Boolean(report)}
          {minimum}
          {onMinimum} />
      {/key}
    {:else}
      {#key study}
        <StudyChart {study} {personal} />
      {/key}
      <p class="reference-note">
        <Citation id={study.source} /> - {model && personal === null
          ? tr('Your report starts at {0} Mb.', decimal(model.originalMinimum))
          : study.strict
            ? tr('This study excludes runs exactly at the cutoff. The dashboard includes them.')
            : tr('Methods differ. For context only.')}
      </p>
    {/if}
  </div>
{/snippet}

<DetailDialog bind:this={method} />
