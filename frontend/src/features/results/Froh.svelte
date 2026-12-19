<script lang="ts">
  import { type Dashboard, type Inspect, prettyMb } from '../../domain/dashboard';
  import { cutoffs, thresholds } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal } from '../../shared/format/numbers';
  import RunStats from '../roh/RunStats.svelte';
  import { meaning } from './meaning';
  import ThresholdGuide from './ThresholdGuide.svelte';

  interface Props {
    model: Dashboard | null;
    inspect: Inspect;
    input: {
      label: string;
      hint: string;
    };
    openFile: () => void;
    select: (minimum: number) => void;
  }

  let { model, inspect, select, input, openFile }: Props = $props();

  let guide: ThresholdGuide;

  const selected = $derived(thresholds.findIndex(threshold => threshold.mb === model?.minimum));

  const marks = Array.from({ length: 63 }, (_, index) => {
    const progress = index / 62;
    const angle = progress * 8.8 + 0.8;
    const x = 20 + 160 * progress;
    const y = 200 - 240 * progress;
    const offset = 55 * Math.sin(angle);

    return {
      x1: x - offset * 0.83,
      x2: x + offset * 0.83,
      y1: y - offset * 0.55,
      y2: y + offset * 0.55,
      angle
    };
  });
</script>

<section id="score" class="froh" aria-labelledby="score-label">
  <div class="lead">
    <svg id="helix" viewBox="0 0 212 182" aria-hidden="true">
      {#each marks as mark}
        <line
          x1={mark.x1}
          y1={mark.y1}
          x2={mark.x2}
          y2={mark.y2}
          stroke="currentColor"
          stroke-width="1.2"
          opacity={0.18 + 0.43 * Math.abs(Math.sin(mark.angle))} />

        <circle cx={mark.x1} cy={mark.y1} r={1.9 + 0.75 * Math.cos(mark.angle)} fill="currentColor" />

        <circle cx={mark.x2} cy={mark.y2} r={1.9 - 0.75 * Math.cos(mark.angle)} fill="currentColor" />
      {/each}
    </svg>

    <div class="row score-head">
      <h2 id="score-label">F<sub>ROH</sub></h2>

      {#if model}
        <button
          type="button"
          class="on-score"
          onclick={() => {
            if (model) {
              inspect(tr('Qualifying segments'), model.segments, [
                tr(
                  'Minimum length ≥ {0} Mb. Denominator {1} Mb.',
                  decimal(model.minimum),
                  prettyMb(model.denominator / 1_000_000)
                )
              ]);
            }
          }}>
          {tr('Details')}
        </button>
      {:else}
        <button type="button" class="on-score select-file" onclick={openFile}>
          {input.label}
        </button>
      {/if}
    </div>

    <div id="value" aria-live="polite">
      <strong id="froh" dir="ltr">
        {#if model}
          {#each model.score.split(/([%٪])/u) as part}
            {#if part === '%' || part === '٪'}
              <span>{part}</span>
            {:else}
              {part}
            {/if}
          {/each}
        {:else}
          —
        {/if}
      </strong>
    </div>

    <p>
      {#if model?.direct}
        <span>
          {model.originalCount === 0 ? tr('No runs detected') : tr('Direct comparison')}{model.flagged
            ? '*'
            : ''} - ≥
          {decimal(model.minimum)} Mb
        </span>
      {:else}
        {model ? tr('Share of the analysed genome in runs ≥ {0} Mb', decimal(model.minimum)) : input.hint}
      {/if}
    </p>
  </div>

  <RunStats {model} summary />
</section>

<section id="profile" class="froh-profile" aria-labelledby="profile-title">
  <div class="row">
    <h2 id="profile-title">F<sub>ROH</sub> {tr('by minimum length')}</h2>

    <button
      type="button"
      class="info"
      onclick={() => guide.open(Math.max(0, selected))}
      aria-label={tr('About minimum length')}
      aria-haspopup="dialog">
      <svg class="icon" aria-hidden="true">
        <use href="#help" />
      </svg>
    </button>
  </div>

  <div id="levels" role="group" aria-label={tr('Choose a cumulative minimum length')}>
    {#each thresholds as threshold, index}
      {const row = $derived(model?.profile[index])}
      {const cutoff = $derived(`≥ ${decimal(threshold.mb)} Mb`)}
      {const description = $derived(
        `${tr(threshold.category)} - ${meaning(threshold)}` +
          (row?.flagged ? ` - ${tr('Estimated F-ROH')}` : '')
      )}

      <div class="threshold">
        <button
          type="button"
          class="level threshold-row"
          aria-pressed={selected === index}
          disabled={!row?.measured}
          title={row && !row.measured ? tr('Not measured at this threshold') : description}
          onclick={() => select(cutoffs[index])}>
          <span>{cutoff}</span>

          <span class="meter">
            <i style:width={`${row && model ? (row.length / model.maxProfile) * 100 : 0}%`}></i>
          </span>

          <b class="threshold-value">{row?.share ?? '—'}</b>
        </button>

        <button
          type="button"
          class="threshold-source"
          aria-label={`${tr('Sources')} - F-ROH ${cutoff}`}
          title={description}
          aria-haspopup="dialog"
          onclick={() => guide.open(index)}>
          <svg class="icon" aria-hidden="true">
            <use href="#book" />
          </svg>
        </button>
      </div>
    {/each}
  </div>
</section>

<ThresholdGuide bind:this={guide} profile={model?.profile} direct={Boolean(model?.direct)} />
