<script lang="ts">
  import type { Dashboard } from '../../domain/dashboard';
  import { ranges } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal, percent, range } from '../../shared/format/numbers';

  interface Props {
    model: Dashboard | null;
    active: number;
    toggle: (index: number) => void;
  }

  let { model, active, toggle }: Props = $props();

  const point = (turn: number): string =>
    [100 + 97 * Math.sin(2 * Math.PI * turn), 100 - 97 * Math.cos(2 * Math.PI * turn)].join(' ');

  function slice(start: number, count: number, total: number): string {
    if (count === total) {
      return 'M100 3 A97 97 0 1 1 100 197 A97 97 0 1 1 100 3 Z';
    }

    return (
      'M100 100 L' +
      point(start / total) +
      ' A97 97 0 ' +
      (2 * count > total ? 1 : 0) +
      ' 1 ' +
      point((start + count) / total) +
      ' Z'
    );
  }
</script>

<div class="pie-layout">
  <svg id="pie" viewBox="0 0 200 200" role="group" aria-label={tr('Share of qualifying runs by count')}>
    {#if model && model.count > 0}
      {#each model.bins as group, index}
        {const before = $derived(model.bins.slice(0, index).reduce((sum, bin) => sum + bin.count, 0))}

        {#if group.count > 0}
          <path
            d={slice(before, group.count, model.count)}
            data-group={index}
            role="button"
            tabindex="0"
            class={{ 'muted-group': active !== -1 && active !== index }}
            aria-label={tr('Highlight {0} Mb runs', group.label)}
            aria-pressed={active === index}
            onclick={() => toggle(index)}
            onkeydown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggle(index);
              }
            }}>
            <title>
              {group.label} Mb - {decimal(group.count)} ({percent(group.share)})
            </title>
          </path>
        {/if}
      {/each}
    {:else}
      <circle cx="100" cy="100" r="91" fill="none" stroke="var(--track)" stroke-width="10" />

      <text x="100" y="107" font-size="20" text-anchor="middle" fill="var(--sub)">
        {model ? tr('No runs') : '—'}
      </text>
    {/if}
  </svg>

  <div id="groups" role="group" aria-label={tr('Highlight a length group')}>
    {#each ranges as label, index}
      {const row = $derived(model?.bins[index])}

      <button
        type="button"
        data-group={index}
        disabled={!row || row.count === 0}
        aria-pressed={active === index}
        onclick={() => toggle(index)}>
        <i aria-hidden="true"></i>
        <span>{row?.label ?? range(label)} Mb</span>

        <b>{row?.measured ? decimal(row.count) : row ? 'N/M' : '—'}</b>

        <small>
          {row?.measured && model && model.count > 0 ? percent(row.share) : '—'}
        </small>
      </button>
    {/each}
  </div>
</div>
