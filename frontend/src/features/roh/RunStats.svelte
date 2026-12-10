<script lang="ts">
  import { type Dashboard, prettyMb } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import { fmt } from '../../shared/format/numbers';

  let { model, summary = false }: { model: Dashboard | null; summary?: boolean } = $props();
</script>

{#snippet length(label: string, value?: number)}
  <div>
    <dt>{label}</dt>
    <dd>
      {#if value !== undefined}{prettyMb(value)} <span>Mb</span>{:else}—{/if}
    </dd>
  </div>
{/snippet}

<dl id={summary ? 'totals' : 'run-stats'} class:froh-summary={summary}>
  {#if summary}<div>
      <dt>{tr('Runs')}</dt>
      <dd>{model ? fmt(model.count) : '—'}</dd>
    </div>{/if}
  {@render length(tr('Total length'), model?.total)}
  {#if !summary}{@render length(tr('Mean length'), model?.count ? model.mean : undefined)}{/if}
  {@render length(tr('Longest'), model?.count ? model.longest : undefined)}
</dl>
