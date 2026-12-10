<script lang="ts">
  import type { Dashboard } from '../../domain/dashboard';
  import { ranges } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { percent, range } from '../../shared/format/numbers';

  let { model, active, toggle }: { model: Dashboard | null; active: number; toggle: (i: number) => void } =
    $props();
  const point = (t: number) =>
    [100 + 97 * Math.sin(2 * Math.PI * t), 100 - 97 * Math.cos(2 * Math.PI * t)].join(' ');
  function slice(start: number, n: number, total: number) {
    if (n === total) {
      return 'M100 3 A97 97 0 1 1 100 197 A97 97 0 1 1 100 3 Z';
    }
    return (
      'M100 100 L' +
      point(start / total) +
      ' A97 97 0 ' +
      (2 * n > total ? 1 : 0) +
      ' 1 ' +
      point((start + n) / total) +
      ' Z'
    );
  }
</script>

<div class="pie-layout">
  <svg id="pie" viewBox="0 0 200 200" role="group" aria-label={tr('Share of qualifying runs by count')}>
    {#if model?.count}
      {#each model.bins as g, i}
        {@const before = model.bins.slice(0, i).reduce((a, b) => a + b.count, 0)}
        {#if g.count}
          <path
            d={slice(before, g.count, model.count)}
            data-group={i}
            role="button"
            tabindex="0"
            class:muted-group={active !== -1 && active !== i}
            aria-label={tr('Highlight {0} Mb runs', g.label)}
            aria-pressed={active === i}
            onclick={() => toggle(i)}
            onkeydown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle(i);
              }
            }}>
            <title>{g.label} Mb · {g.count} ({percent(g.share)})</title>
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
    {#each ranges as label, i}
      {@const row = model?.bins[i]}
      <button
        type="button"
        data-group={i}
        disabled={!row?.count}
        aria-pressed={active === i}
        onclick={() => toggle(i)}>
        <i aria-hidden="true"></i><span>{row?.label ?? range(label)} Mb</span>
        <b>{row?.measured ? row.count : row ? 'N/M' : '—'}</b>
        <small>{row?.measured && model?.count ? percent(row.share) : '—'}</small>
      </button>
    {/each}
  </div>
</div>
