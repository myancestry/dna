<script lang="ts">
  import type { Dashboard, Inspect } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import { decimal, fmt } from '../../shared/format/numbers';
  import Modal from '../../shared/ui/Modal.svelte';
  import Composition from './Composition.svelte';
  import RunStats from './RunStats.svelte';

  interface Props {
    model: Dashboard | null;
    compact: boolean;
    inspect: Inspect;
  }

  let { model, compact, inspect }: Props = $props();

  let active = $state(-1);
  let breakdown = $state<Modal>();

  let runLabel = $derived(model ? fmt(model.count) + (model.count === 1 ? tr(' run') : tr(' runs')) : '—');

  function toggle(index: number): void {
    active = active === index ? -1 : index;
  }

  function details(): void {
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
    <div class="expanded-pie">
      <Composition {model} {active} {toggle} />
    </div>

    <RunStats {model} />

    <div class="row dialog-foot">
      <span>{runLabel}</span>

      <button type="button" class="subtle" onclick={details}>
        {tr('Details')}
      </button>
    </div>
  </Modal>
{/if}

<section id="hist" class="roh" aria-labelledby="hist-title">
  <div class="row">
    <h2 id="hist-title">
      {tr('Run lengths')} <span class="hint">(Mb)</span>
    </h2>

    <button
      type="button"
      class="link"
      disabled={!model}
      onclick={() => {
        if (compact) {
          details();
        } else {
          breakdown?.open();
        }
      }}>
      {compact ? tr('Details') : tr('Composition')}
    </button>
  </div>

  {#if model}
    <div class="plot" id="histogram" role="group" aria-label={tr('ROH length distribution')}>
      {#each model.bins as bin, index}
        <button
          type="button"
          data-group={index}
          class={['bin', { zero: bin.count === 0, 'muted-group': active !== -1 && active !== index }]}
          disabled={bin.count === 0}
          aria-label={`${bin.label} Mb, ${bin.measured ? decimal(bin.count) + tr(' runs') : tr('not measured')}`}
          style:--part={bin.count / model.maxBin}
          onclick={() => inspect(`${tr('Runs - ')}${bin.label} Mb`, bin.segments)}>
          <b>{bin.measured ? decimal(bin.count) : '—'}</b>
          <i></i>
          <span>{bin.label}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="empty">
      <svg class="icon" aria-hidden="true">
        <use href="#chart" />
      </svg>
      {tr('Number of runs in each length range')}
    </p>
  {/if}

  {#if compact}
    <RunStats {model} />
  {/if}
</section>
