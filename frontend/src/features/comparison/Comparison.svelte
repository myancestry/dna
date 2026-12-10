<script lang="ts">
  import { comparisonSummary, personalValue, studyLabel } from '../../domain/comparison';
  import { type Dashboard, defaultMinimum } from '../../domain/dashboard';
  import { defaultStudy, type Series, studies, studyIds } from '../../domain/published-references';
  import type { Report } from '../../domain/report';
  import { MB } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal } from '../../shared/format/numbers';
  import Citation from '../../shared/ui/Citation.svelte';
  import Modal from '../../shared/ui/Modal.svelte';
  import StudyChart from './StudyChart.svelte';

  let {
    report,
    model,
    wide,
    visible,
    onSources
  }: {
    report: Report | null;
    model: Dashboard | null;
    wide: boolean;
    visible: boolean;
    onSources: (study: Series) => void;
  } = $props();
  let dialog = $state<Modal>();
  const minimum = $derived(model?.minimum ?? defaultMinimum / MB);
  let selection = $derived(defaultStudy(minimum));
  const study = $derived(studies[selection]);
  const personal = $derived(personalValue(report, study));
  const summary = $derived(comparisonSummary(model, study, personal));
  const metric = $derived(`F-ROH ≥ ${decimal(minimum)} Mb`);
</script>

{#if wide}
  <section id="compare" aria-labelledby="compare-title">
    <div class="row">
      <h2 id="compare-title">{tr('Compare')}</h2>
      <svg class="icon" aria-hidden="true"><use href="#globe" /></svg>
    </div>
    <div class="compare-summary" aria-live="polite">
      {#if model}<div><strong>{model.score}</strong><span>{metric}</span></div>{/if}
      <p>{summary}</p>
    </div>
    <button type="button" class="plain link" onclick={() => dialog?.open()}>
      {tr('Compare results')}<svg class="icon" aria-hidden="true"><use href="#right" /></svg>
    </button>
  </section>
  <Modal bind:this={dialog} title={tr('Compare results')} icon="globe" width={970}>{@render chart()}</Modal>
{:else if visible}
  <section id="compare" aria-label={tr('Compare results')}>{@render chart()}</section>
{/if}

{#snippet chart()}
  <div class="comparison">
    {#if !wide && model}
      <p class="inline-standing" aria-live="polite">
        <strong>{model.score} · {metric}</strong> <span>{summary}</span>
      </p>
    {/if}
    <div class="row comparison-tools">
      <select
        class="reference-mode"
        aria-label={tr('Reference dataset and ROH threshold')}
        bind:value={selection}>
        <optgroup label={tr('Published means')}>
          {#each studyIds as id}<option value={id}>{studyLabel(studies[id])}</option>{/each}
        </optgroup>
      </select>
      <button type="button" class="text-button" onclick={() => onSources(study)}>{tr('Sources')}</button>
    </div>
    {#key study}<StudyChart {study} {personal} />{/key}
    <p class="reference-note">
      <Citation id={study.source} /> · {model && personal === null
        ? tr('Your report starts at {0} Mb.', decimal(model.originalMinimum))
        : tr('Methods differ. For context only.')}
    </p>
  </div>
{/snippet}
