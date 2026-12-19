<script lang="ts">
  import type { Size } from '../../app/view';
  import type { Dashboard, Inspect } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import { decimal, fixed } from '../../shared/format/numbers';
  import Segmented from '../../shared/ui/Segmented.svelte';

  interface Props {
    model: Dashboard | null;
    size: Size;
    land: boolean;
    inspect: Inspect;
    contributions: () => void;
  }

  let { model, size, land, inspect, contributions }: Props = $props();

  let selected = $state(0);
  let height = $state(0);
  let totals = $state(false);

  const vertical = $derived(totals && size !== 'one');

  const maximum = $derived(Math.max(1, ...(model?.rows.map(row => Math.ceil(row.mb)) ?? [])));

  const columns = $derived(size === 'one' && !land ? 1 : 2);

  const target = $derived.by(() => {
    if (size === 'wide') {
      return 20;
    }

    if (columns === 1) {
      return 37;
    }

    return land ? 27 : 31;
  });

  const perColumn = $derived(Math.max(1, Math.min(22 / columns, Math.floor(height / target))));

  const pageSize = $derived(perColumn * columns);
  const start = $derived(Math.floor(selected / pageSize) * pageSize);
  const end = $derived(Math.min(22, start + pageSize));
  const row = $derived(model?.rows[selected]);

  function turn(offset: number): void {
    selected = Math.max(0, Math.min(21, start + offset * pageSize));
  }
</script>

<section id="map" class="chromosomes" aria-labelledby="map-title">
  <div class="row">
    <h2 id="map-title">
      {vertical ? tr('ROH per chromosome') : tr('Chromosome map')}
    </h2>

    {#if size !== 'one' && model}
      <Segmented
        label={tr('Chromosome view')}
        options={[tr('Positions'), tr('Totals')]}
        bind:second={totals} />
    {/if}

    <div class="key">
      {#if !vertical}
        <span class="key-chr"><i></i>{tr('Chromosome')}</span>
      {/if}

      <span><i></i>ROH (Mb)</span>

      <button type="button" class="link" onclick={contributions} disabled={!model}>
        F<sub>ROH</sub>
      </button>
    </div>
  </div>

  {#if model}
    <div
      id="tracks"
      class={{ vertical }}
      bind:clientHeight={height}
      style:--cols={columns}
      style:--rows={perColumn}
      role="group"
      aria-label={tr('Select a chromosome')}>
      {#if vertical}
        <div class="scale" aria-hidden="true">
          <span>{maximum}</span>
          <span>{decimal(maximum / 2)}</span>
          <span>0</span>
        </div>
      {/if}

      {#each vertical ? model.rows : model.rows.slice(start, end) as chromosome (chromosome.chr)}
        <button
          type="button"
          class={vertical ? 'chr-column' : 'chr'}
          title={`Chr ${decimal(chromosome.chr)} - ${fixed(chromosome.mb)} Mb`}
          aria-pressed={chromosome.chr === selected + 1}
          onclick={() => (selected = chromosome.chr - 1)}
          aria-label={tr(
            'Chromosome {0}, {1} runs, {2} Mb',
            decimal(chromosome.chr),
            decimal(chromosome.runs.length),
            fixed(chromosome.mb)
          )}>
          {#if vertical}
            <span style:height={`${(chromosome.mb / maximum) * 100}%`}></span>
            <b>{decimal(chromosome.chr)}</b>
          {:else}
            <span class="id">{decimal(chromosome.chr)}</span>

            <span class="rod" style:width={`${(chromosome.length / model.maxChromosome) * 100}%`}>
              {#each chromosome.runs as run}
                <i
                  style:left={`${(run.start / chromosome.length) * 100}%`}
                  style:width={`${(run.mb / chromosome.length) * 100}%`}></i>
              {/each}
            </span>

            <span class="amount">{fixed(chromosome.mb, 1)}</span>
          {/if}
        </button>
      {/each}
    </div>

    <div id="mapfoot">
      {#if row}
        <div id="info" aria-live="polite">
          <b>Chr {decimal(row.chr)}</b>

          <span>
            {decimal(row.runs.length)}
            {row.runs.length === 1 ? tr('run') : tr('runs')}
          </span>

          {#if vertical}
            <span>{fixed(row.mb)} Mb</span>
          {/if}

          <span>{tr('{0} of genome', row.share)}</span>

          <button
            type="button"
            class="link"
            onclick={() => {
              if (row) {
                inspect(`${tr('Chromosome')} ${decimal(row.chr)}`, row.segments);
              }
            }}>
            {tr('Details')}
          </button>
        </div>
      {/if}

      {#if !vertical && pageSize < 22}
        <div id="pager">
          <button
            type="button"
            id="prev"
            aria-label={tr('Previous chromosomes')}
            disabled={start === 0}
            onclick={() => turn(-1)}>
            <svg class="icon" aria-hidden="true">
              <use href="#right" />
            </svg>
          </button>

          <span id="range">
            {start + 1}–{tr('{0} of {1}', end, 22)}
          </span>

          <button
            type="button"
            id="next"
            aria-label={tr('Next chromosomes')}
            disabled={end === 22}
            onclick={() => turn(1)}>
            <svg class="icon" aria-hidden="true">
              <use href="#right" />
            </svg>
          </button>
        </div>
      {/if}
    </div>
  {:else}
    <p class="empty">
      <svg class="icon" aria-hidden="true">
        <use href="#genome" />
      </svg>
      {tr('Positions of runs across the 22 autosomes')}
    </p>
  {/if}
</section>
