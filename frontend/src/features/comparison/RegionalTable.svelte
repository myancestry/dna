<script lang="ts">
  import { cutoffs } from '../../domain/roh.ts';
  import { localize, tr } from '../../i18n/locale';
  import { detailedPct, fmt } from '../../shared/format/numbers';
  import { type Experiment, rule, title } from './experiment';
  import type { ComparisonLine } from './regional';

  interface Props {
    experiment: Experiment;
    lines: ComparisonLine[];
    heading: string;
    selected: number;
    onLength: (bp: number) => void;
  }

  let { experiment, lines, heading, selected, onLength }: Props = $props();

  const flagged = $derived(lines.some(line => line.cells.some(cell => cell?.flagged)));

  const missing = $derived(lines.some(line => line.cells.includes(null)));
</script>

<div class="regional-view" dir="ltr">
  <div class="regional-scroll">
    <table
      class="regional-means"
      aria-label={`${title(experiment)} - ${heading} - ${tr('F-ROH by minimum length')}`}>
      <thead>
        <tr>
          <th scope="col">
            {heading} <small>n</small>
          </th>

          {#each cutoffs as bp}
            <th
              scope="col"
              class={{ 'active-cut': bp === selected }}
              aria-sort={bp === selected ? 'descending' : undefined}>
              <button
                type="button"
                onclick={() => onLength(bp)}
                title={`${tr('View chart for')} ${rule(bp)}`}>
                {rule(bp)}
              </button>
            </th>
          {/each}
        </tr>
      </thead>

      <tbody>
        {#each lines as line}
          {const personal = $derived(line.kind === 'personal')}

          <tr class={{ 'pooled-mean': line.kind === 'pooled', 'regional-kit': personal }}>
            <th scope="row">
              <span>{localize(line.label)}</span>

              {#if line.count !== null}
                <small>{fmt(line.count)}</small>
              {/if}
            </th>

            {#each line.cells as cell, index}
              {#if cell}
                <td
                  class={{ 'active-cut': cutoffs[index] === selected, 'low-density': cell.flagged }}
                  title={cell.n
                    ? `${fmt(cell.n)} ${tr('samples')}`
                    : cell.flagged
                      ? tr('Estimated F-ROH')
                      : tr('Your F-ROH')}>
                  <span>{detailedPct(cell.value)}</span>{#if cell.flagged}<sup>*</sup>{/if}

                  {#if cell.n && line.count === null}
                    <small>n = {fmt(cell.n)}</small>
                  {/if}
                </td>
              {:else}
                <td class="missing-mean" title={tr('Unavailable')}> — </td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="regional-key">
    <span>
      {tr('Sorted by F-ROH')}
      {rule(selected)} -
      {tr('Each person has equal weight in the mean.')}
    </span>

    {#if flagged}
      <span class="density-key"><b>*</b> {tr('Estimate')}</span>
    {/if}

    <span class="scroll-lengths">{tr('Scroll for more lengths')} ↔</span>

    {#if missing}
      <span>— {tr('Unavailable')}</span>
    {/if}
  </div>
</div>
