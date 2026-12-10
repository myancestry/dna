<script lang="ts">
  import type { Size } from '../../app/view';
  import type { Dashboard, Inspect } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import { decimal, fixed } from '../../shared/format/numbers';
  import Segmented from '../../shared/ui/Segmented.svelte';

  let {
    model,
    size,
    land,
    inspect,
    contributions
  }: {
    model: Dashboard | null;
    size: Size;
    land: boolean;
    inspect: Inspect;
    contributions: () => void;
  } = $props();
  let selected = $state(0),
    height = $state(0);
  let totals = $state(false);
  let vertical = $derived(totals && size !== 'one');
  let maximum = $derived(Math.max(1, ...(model?.rows.map(r => Math.ceil(r.mb)) ?? [])));
  let columns = $derived(size === 'one' && !land ? 1 : 2);
  let target = $derived(size === 'wide' ? 20 : columns === 1 ? 37 : land ? 27 : 31);
  let perColumn = $derived(Math.max(1, Math.min(22 / columns, Math.floor(height / target))));
  let pageSize = $derived(perColumn * columns);
  let start = $derived(Math.floor(selected / pageSize) * pageSize);
  let end = $derived(Math.min(22, start + pageSize));
  let row = $derived(model?.rows[selected]);
  function turn(n: number) {
    selected = Math.max(0, Math.min(21, start + n * pageSize));
  }
</script>

<section id="map" class="chromosomes" aria-labelledby="map-title">
  <div class="row">
    <h2 id="map-title">{vertical ? tr('ROH per chromosome') : tr('Chromosome map')}</h2>
    {#if size !== 'one' && model}
      <Segmented
        label={tr('Chromosome view')}
        options={[tr('Positions'), tr('Totals')]}
        bind:second={totals} />
    {/if}
    <div class="key">
      {#if !vertical}<span class="key-chr"><i></i>{tr('Chromosome')}</span>{/if}<span><i></i>ROH (Mb)</span>
      <button type="button" class="link" onclick={contributions} disabled={!model}>F<sub>ROH</sub></button>
    </div>
  </div>
  {#if model}
    <div
      id="tracks"
      class:vertical
      bind:clientHeight={height}
      style:--cols={columns}
      style:--rows={perColumn}
      role="group"
      aria-label={tr('Select a chromosome')}>
      {#if vertical}
        <div class="scale" aria-hidden="true">
          <span>{maximum}</span><span>{decimal(maximum / 2)}</span><span>0</span>
        </div>
      {/if}
      {#each vertical ? model.rows : model.rows.slice(start, end) as r (r.chr)}
        <button
          type="button"
          class={vertical ? 'chr-column' : 'chr'}
          title={`Chr ${r.chr} · ${fixed(r.mb)} Mb`}
          aria-pressed={r.chr === selected + 1}
          onclick={() => (selected = r.chr - 1)}
          aria-label={tr('Chromosome {0}, {1} runs, {2} Mb', r.chr, r.runs.length, fixed(r.mb))}>
          {#if vertical}
            <span style:height={`${(r.mb / maximum) * 100}%`}></span>
            <b>{r.chr}</b>
          {:else}
            <span class="id">{r.chr}</span>
            <span class="rod" style:width={`${(r.length / model.maxChromosome) * 100}%`}>
              {#each r.runs as run}
                <i
                  style:left={`${(run.start / r.length) * 100}%`}
                  style:width={`${(run.mb / r.length) * 100}%`}></i>
              {/each}
            </span>
            <span class="amount">{fixed(r.mb, 1)}</span>
          {/if}
        </button>
      {/each}
    </div>
    <div id="mapfoot">
      {#if row}
        <div id="info" aria-live="polite">
          <b>Chr {row.chr}</b><span>
            {row.runs.length}
            {row.runs.length === 1 ? tr('run') : tr('runs')}
          </span>
          {#if vertical}<span>{fixed(row.mb)} Mb</span>{/if}
          <span>{tr('{0} of genome', row.share)}</span>
          <button
            type="button"
            class="link"
            onclick={() => row && inspect(`${tr('Chromosome')} ${row.chr}`, row.segments)}>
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
            <svg class="icon" aria-hidden="true"><use href="#right" /></svg>
          </button>
          <span id="range">{start + 1}–{tr('{0} of {1}', end, 22)}</span>
          <button
            type="button"
            id="next"
            aria-label={tr('Next chromosomes')}
            disabled={end === 22}
            onclick={() => turn(1)}>
            <svg class="icon" aria-hidden="true"><use href="#right" /></svg>
          </button>
        </div>
      {/if}
    </div>
  {:else}
    <p class="empty">
      <svg class="icon" aria-hidden="true"><use href="#genome" /></svg>{tr(
        'Positions of runs across the 22 autosomes'
      )}
    </p>
  {/if}
</section>
