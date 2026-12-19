<script lang="ts">
  import { comparisonRows, formatLength, sampleLabel } from '../../domain/comparison';
  import type { Series } from '../../domain/published-references';
  import { tr } from '../../i18n/locale';
  import { decimal, fmt, pct } from '../../shared/format/numbers';
  import Pager from '../../shared/ui/Pager.svelte';

  interface Props {
    study: Pick<Series, 'metric' | 'rows'>;
    personal: number | null;
    label?: string;
  }

  let { study, personal, label }: Props = $props();

  let width = $state(0);
  let height = $state(0);
  let page = $state(0);

  const rowHeight = 33;

  const chart = $derived(comparisonRows(study.rows, personal));
  const format = $derived(study.metric === 'Total' ? formatLength : pct);
  const count = $derived(chart.rows.length);
  const columns = $derived(width >= 650 && count > 9 ? 2 : 1);

  const capacity = $derived(
    Math.ceil(count / columns) * rowHeight <= height
      ? Math.max(1, count)
      : Math.max(1, Math.floor((height - 46) / rowHeight)) * columns
  );

  const total = $derived(Math.ceil(count / capacity));
  const start = $derived(page * capacity);
  const visible = $derived(chart.rows.slice(start, start + capacity));

  $effect(() => {
    if (page >= total) {
      page = Math.max(0, total - 1);
    }
  });
</script>

<div class="chart-space" bind:clientWidth={width} bind:clientHeight={height}>
  <div
    class="globalbars"
    role="group"
    aria-label={label ?? tr('Published means with personal context')}
    style:--columns={columns}
    style:--rows={Math.ceil(visible.length / columns)}>
    {#each visible as row}
      {const name = $derived(sampleLabel(row.label))}
      {const value = $derived(format(row.value))}
      {const extra = $derived(
        row.n !== undefined ? `n = ${fmt(row.n)}` : row.sd !== undefined ? `SD ${decimal(row.sd)} Mb` : ''
      )}

      <div
        class={['globalrow', { 'your-row': row.personal }]}
        title={[name, value, extra].filter(Boolean).join(' - ')}>
        <span>
          {name}
          {#if extra}
            <small>{extra}</small>
          {/if}
        </span>

        <div class="bartrack">
          <div class={{ personal: row.personal }} style:width={`${(row.value / chart.maximum) * 100}%`}></div>

          {#if chart.marker !== null}
            <i class="personal-marker" aria-hidden="true" style:left={`${chart.marker}%`}></i>
          {/if}
        </div>

        <strong>{value}</strong>
      </div>
    {/each}
  </div>

  <Pager bind:page {total} />
</div>
