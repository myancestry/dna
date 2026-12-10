<script lang="ts">
  import type { Dashboard } from '../../domain/dashboard';
  import { thresholds } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal } from '../../shared/format/numbers';
  import Citation from '../../shared/ui/Citation.svelte';
  import Modal from '../../shared/ui/Modal.svelte';
  import Pager from '../../shared/ui/Pager.svelte';

  let { profile }: { profile?: Dashboard['profile'] } = $props();
  let modal: Modal;
  let page = $state(0);
  const entry = $derived(thresholds[page]);
  const row = $derived(profile?.[page]);
  export function open(index: number) {
    page = index;
    modal.open();
  }
</script>

<Modal bind:this={modal} title={tr('F-ROH by minimum length')} icon="dna" width={550}>
  <div class="threshold-guide" aria-live="polite">
    <div class="row">
      <strong dir="ltr">≥ {decimal(entry.mb)} Mb</strong>
      {#if row}<b dir="ltr" class="threshold-share">{row.share}</b>{/if}
    </div>
    <p>{tr(entry.detail)}</p>
    <p class="definition">
      {row?.measured === false
        ? tr('Not measured at this threshold')
        : tr('Share of the analysed genome in runs ≥ {0} Mb', decimal(entry.mb))}
    </p>
    <div class="citations">
      <b>{tr('Sources')}</b>
      {#each entry.sources as id}<Citation {id} />{/each}
    </div>
  </div>
  <Pager bind:page total={thresholds.length} />
</Modal>
