<script lang="ts">
  import type { Dashboard } from '../../domain/dashboard';
  import { MB, thresholds } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal, detailedPct } from '../../shared/format/numbers';
  import Citation from '../../shared/ui/Citation.svelte';
  import Modal from '../../shared/ui/Modal.svelte';
  import Pager from '../../shared/ui/Pager.svelte';
  import { experiments, originalId, title } from '../comparison/experiment';
  import { meaning } from './meaning';

  interface Props {
    profile?: Dashboard['profile'];
    direct: boolean;
  }

  let { profile, direct }: Props = $props();

  const cohort = experiments.find(experiment => experiment.id === originalId);

  let modal: Modal;
  let page = $state(0);

  const entry = $derived(thresholds[page]);
  const row = $derived(profile?.[page]);
  const context = $derived('context' in entry ? entry.context : undefined);

  const pooled = $derived(
    cohort?.rows.find(row => !row.strict && row.scope === 'global' && row.bp === entry.mb * MB)
  );

  export function open(index: number): void {
    page = index;
    modal.open();
  }
</script>

<Modal bind:this={modal} title={tr('F-ROH by minimum length')} icon="dna" width={550}>
  <div class="threshold-guide" aria-live="polite">
    <div class="row">
      <strong dir="ltr">≥ {decimal(entry.mb)} Mb</strong>

      {#if row}
        <b dir="ltr" class="threshold-share">{row.share}</b>
      {/if}
    </div>

    <div class="threshold-description">
      <h3>{tr(entry.category)}</h3>
      <p>{meaning(entry)}</p>
    </div>

    {#if context}
      <aside class="founder-note">
        <h4>{tr(context.heading)}</h4>
        <p>{tr(context.text)}</p>
      </aside>
    {/if}

    {#if row?.flagged}
      <p>* {tr('Estimated F-ROH. Some runs may be missed.')}</p>
    {/if}

    {#if cohort && pooled && (!profile || direct)}
      <div class="study-mean">
        <span>{title(cohort)} - {tr('Mean F-ROH')}</span>
        <b dir="ltr">{detailedPct(pooled.value)}</b>
      </div>
    {/if}

    <p class="definition">
      {row?.measured === false
        ? tr('Not measured at this threshold')
        : tr('Share of the analysed genome in runs ≥ {0} Mb', decimal(entry.mb))}
    </p>

    <div class="citations">
      <b>{tr('Sources')}</b>

      {#each entry.sources as id}
        <Citation {id} />
      {/each}

      {#if context}
        <Citation id={context.source} />
      {/if}
    </div>
  </div>

  <Pager bind:page total={thresholds.length} />
</Modal>
