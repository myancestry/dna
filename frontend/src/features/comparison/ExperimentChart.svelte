<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cutoffs, MB } from '../../domain/roh';
  import { localize, tr } from '../../i18n/locale';
  import { detailedPct, fmt } from '../../shared/format/numbers';
  import Citation from '../../shared/ui/Citation.svelte';
  import Segmented from '../../shared/ui/Segmented.svelte';
  import { type Experiment, type Result, rule, title } from './experiment';
  import RegionalTable from './RegionalTable.svelte';
  import { closestGroup, comparisonLines } from './regional';

  interface Props {
    experiment: Experiment;
    result?: Result;
    compactGap?: Snippet<[number]>;
    dataset?: Snippet;
    onMethod?: () => void;
    hasReport: boolean;
    minimum: number;
    onMinimum: (bp: number) => void;
  }

  let {
    experiment: exp,
    result,
    compactGap,
    dataset,
    onMethod,
    hasReport,
    minimum,
    onMinimum
  }: Props = $props();

  let scope = $state('region');
  let table = $state(false);

  const scopes = $derived(
    [
      ['region', 'Regions', 'Region'],
      ['population', 'Populations', 'Population'],
      ['origin', 'Geographic origins', 'Geographic origin'],
      ['cohort', 'Kit cohorts', 'Cohort']
    ].filter(([id]) =>
      exp.rows.some(row => !row.strict && (row.scope === id || row.scope === `research_${id}`))
    )
  );

  const bp = $derived(cutoffs.includes(minimum * MB) ? minimum * MB : cutoffs[0]);

  const selected = $derived(rule(bp));
  const lines = $derived(comparisonLines(exp.rows, scope, bp, result));

  const entries = $derived(lines.flatMap(line => line.cells[cutoffs.indexOf(bp)] ?? []));

  const score = $derived(entries.find(row => row.kind === 'personal'));

  const nearest = $derived(score ? closestGroup(entries, score.value) : undefined);

  const maximum = $derived(Math.max(0.000_001, ...entries.map(row => row.value)));

  const heading = $derived(scopes.find(item => item[0] === scope)?.[2] ?? 'Group');

  function openLength(value: number): void {
    onMinimum(value);
    table = false;
  }
</script>

{#snippet groups()}
  <select aria-label={tr('Compare groups')} bind:value={scope}>
    {#each scopes as item}
      <option value={item[0]}>{localize(item[1])}</option>
    {/each}
  </select>
{/snippet}

{#if dataset}
  <div class="row comparison-tools compact-tools">
    {@render dataset()}
    {@render groups()}
  </div>
{/if}

<div class="experiment-tools">
  <Segmented label={tr('Comparison view')} options={[tr('Bar chart'), tr('Table')]} bind:second={table} />

  <div class="experiment-controls">
    {#if dataset}
      <button type="button" class="text-button" onclick={onMethod}>
        {tr('Method')}
      </button>
    {:else}
      <select
        aria-label={tr('Comparison threshold')}
        value={selected}
        onchange={event => onMinimum(cutoffs[event.currentTarget.selectedIndex])}>
        {#each cutoffs as length}
          <option value={rule(length)}>{rule(length)}</option>
        {/each}
      </select>

      {@render groups()}
    {/if}
  </div>
</div>

{#if table}
  <RegionalTable {lines} heading={localize(heading)} experiment={exp} selected={bp} onLength={openLength} />
{:else}
  {#if scope === 'region'}
    {@render compactGap?.(bp)}
  {/if}

  {#key selected + scope}
    <div class="direct-bars" dir="ltr" role="group" aria-label={`${title(exp)} - F-ROH ${selected}`}>
      {#each entries as row}
        <div
          class={['globalrow', { 'your-row': row.kind === 'personal', 'pooled-row': row.kind === 'pooled' }]}
          title={localize(row.label) +
            ' - ' +
            detailedPct(row.value) +
            (row.n ? ` - n = ${fmt(row.n)}` : '')}>
          <span>
            {localize(row.label)}
            {#if row.n}
              <small>n = {fmt(row.n)}</small>
            {/if}
          </span>

          <div class="bartrack">
            <div
              class={{ personal: row.kind === 'personal' }}
              style:width={`${(row.value / maximum) * 100}%`}>
            </div>

            {#if score && row.kind !== 'personal'}
              <i class="personal-marker" aria-hidden="true" style:left={`${(score.value / maximum) * 100}%`}
              ></i>
            {/if}
          </div>

          <strong>
            {detailedPct(row.value)}{#if row.flagged}<sup>*</sup>{/if}
          </strong>
        </div>
      {/each}

      {#if !entries.some(row => row.kind === 'group')}
        <p class="experiment-empty">
          {tr('No group means for this length.')}
        </p>
      {/if}
    </div>
  {/key}
{/if}

<div class="experiment-note" aria-live="polite">
  <span class="study-credit">
    {tr('Adapted from')}
    <Citation id="hgdp" />
  </span>

  {#if !result}
    <p>
      {hasReport
        ? tr('Open the raw kit to compare a saved report with this reference.')
        : tr('Open a single raw kit to see your score.')}
    </p>
  {:else if !table && nearest}
    <p class="contrast-note">
      <span>
        <span class="to-score">{tr('Closest to your score')}</span>
        <span class="short-contrast">{tr('Closest')}</span>
        - {localize(nearest.label)}
        <strong>{detailedPct(nearest.value)}</strong>
      </span>
    </p>
  {/if}

  {#if !table && entries.some(row => row.flagged)}
    <span class="estimate-key">* {tr('Estimate')}</span>
  {/if}
</div>
