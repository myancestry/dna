<script lang="ts">
  import type { Dashboard, Inspect } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import Modal from '../../shared/ui/Modal.svelte';
  import Composition from './Composition.svelte';
  import RunStats from './RunStats.svelte';

  let { model, compact, inspect }: { model: Dashboard | null; compact: boolean; inspect: Inspect } = $props();
  let active = $state(-1);
  let breakdown = $state<Modal>();
  let runLabel = $derived(model ? model.count + (model.count === 1 ? tr(' run') : tr(' runs')) : '—');
  function toggle(i: number) {
    active = active === i ? -1 : i;
  }
  function details() {
    if (!model) {
      return;
    }
    const group = model.bins[active];
    inspect(
      group ? tr('{0} Mb runs', group.label) : tr('Qualifying runs'),
      group?.segments ?? model.segments
    );
  }
</script>

{#if compact}
  <section id="composition" aria-labelledby="composition-title">
    <div class="row">
      <h2 id="composition-title">{tr('ROH composition')}</h2>
      <span class="hint">{runLabel}</span>
    </div>
    <Composition {model} {active} {toggle} />
  </section>
{:else}
  <Modal bind:this={breakdown} title={tr('ROH composition')} icon="chart" width={460}>
    <div class="expanded-pie"><Composition {model} {active} {toggle} /></div>
    <RunStats {model} />
    <div class="row dialog-foot">
      <span>{runLabel}</span><button type="button" class="subtle" onclick={details}> {tr('Details')} </button>
    </div>
  </Modal>
{/if}
<section id="hist" class="roh" aria-labelledby="hist-title">
  <div class="row">
    <h2 id="hist-title">{tr('Run lengths')} <span class="hint">(Mb)</span></h2>
    <button
      type="button"
      class="link"
      disabled={!model}
      onclick={() => (compact ? details() : breakdown?.open())}>
      {compact ? tr('Details') : tr('Composition')}
    </button>
  </div>
  {#if model}
    <div class="plot" id="histogram" role="group" aria-label={tr('ROH length distribution')}>
      {#each model.bins as b, i}
        <button
          type="button"
          data-group={i}
          class="bin"
          class:zero={!b.count}
          class:muted-group={active !== -1 && active !== i}
          disabled={!b.count}
          aria-label={`${b.label} Mb, ${b.measured ? b.count + tr(' runs') : tr('not measured')}`}
          style:--part={b.count / model.maxBin}
          onclick={() => inspect(`${tr('Runs · ') + b.label} Mb`, b.segments)}>
          <b>{b.measured ? b.count : '—'}</b><i></i><span>{b.label}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="empty">
      <svg class="icon" aria-hidden="true"><use href="#chart" /></svg>{tr(
        'Number of runs in each length range'
      )}
    </p>
  {/if}
  {#if compact}<RunStats {model} />{/if}
</section>
