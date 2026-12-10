<script lang="ts">
  import { type Dashboard, type Inspect, prettyMb } from '../../domain/dashboard';
  import { cutoffs, thresholds } from '../../domain/roh';
  import { tr } from '../../i18n/locale';
  import { decimal } from '../../shared/format/numbers';
  import RunStats from '../roh/RunStats.svelte';
  import ThresholdGuide from './ThresholdGuide.svelte';

  let {
    model,
    inspect,
    select,
    input,
    openFile
  }: {
    model: Dashboard | null;
    inspect: Inspect;
    input: { label: string; hint: string };
    openFile: () => void;
    select: (n: number) => void;
  } = $props();
  let guide: ThresholdGuide;
  const selected = $derived(thresholds.findIndex(t => t.mb === model?.minimum));
  const marks = Array.from({ length: 63 }, (_, i) => {
    const t = i / 62,
      a = t * 8.8 + 0.8,
      x = 20 + 160 * t,
      y = 200 - 240 * t,
      d = 55 * Math.sin(a);
    return { x1: x - d * 0.83, x2: x + d * 0.83, y1: y - d * 0.55, y2: y + d * 0.55, a };
  });
</script>

<section id="score" class="froh" aria-labelledby="score-label">
  <div class="lead">
    <svg id="helix" viewBox="0 0 212 182" aria-hidden="true">
      {#each marks as m}
        <line
          x1={m.x1}
          y1={m.y1}
          x2={m.x2}
          y2={m.y2}
          stroke="currentColor"
          stroke-width="1.2"
          opacity={0.18 + 0.43 * Math.abs(Math.sin(m.a))} />
        <circle cx={m.x1} cy={m.y1} r={1.9 + 0.75 * Math.cos(m.a)} fill="currentColor" />
        <circle cx={m.x2} cy={m.y2} r={1.9 - 0.75 * Math.cos(m.a)} fill="currentColor" />
      {/each}
    </svg>
    <div class="row score-head">
      <h2 id="score-label">F<sub>ROH</sub></h2>
      {#if model}<button
          type="button"
          class="on-score"
          onclick={() =>
            model &&
            inspect(tr('Qualifying segments'), model.segments, [
              tr(
                'Minimum length ≥ {0} Mb. Denominator {1} Mb.',
                decimal(model.minimum),
                prettyMb(model.denominator / 1e6)
              )
            ])}>
          {tr('Details')}
        </button>
      {:else}<button type="button" class="on-score select-file" onclick={openFile}>
          {input.label}
        </button>{/if}
    </div>
    <div id="value" aria-live="polite">
      <strong id="froh" dir="ltr">
        {#if model}{#each model.score.split(/([%٪])/u) as part}{#if part === '%' || part === '٪'}<span>
                {part}
              </span>{:else}{part}{/if}{/each}{:else}—{/if}
      </strong>
    </div>
    <p>
      {model ? tr('Share of the analysed genome in runs ≥ {0} Mb', decimal(model.minimum)) : input.hint}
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
      <svg class="icon" aria-hidden="true"><use href="#help" /></svg>
    </button>
  </div>
  <div id="levels" role="group" aria-label={tr('Choose a cumulative minimum length')}>
    {#each thresholds as t, i}
      {@const row = model?.profile[i]}
      {@const cutoff = `≥ ${decimal(t.mb)} Mb`}
      {@const description = tr(t.detail)}
      <div class="threshold">
        <button
          type="button"
          class="level threshold-row"
          aria-pressed={selected === i}
          disabled={!row?.measured}
          title={row && !row.measured ? tr('Not measured at this threshold') : description}
          onclick={() => select(cutoffs[i])}>
          <span>{cutoff}</span><span class="meter">
            <i style:width={`${row && model ? (row.length / model.maxProfile) * 100 : 0}%`}></i>
          </span>
          <b class="threshold-value">{row?.share ?? '—'}</b>
        </button>
        <button
          type="button"
          class="threshold-source"
          aria-label={`${tr('Sources')} · F-ROH ${cutoff}`}
          title={description}
          aria-haspopup="dialog"
          onclick={() => guide.open(i)}>
          <svg class="icon" aria-hidden="true"><use href="#book" /></svg>
        </button>
      </div>
    {/each}
  </div>
</section>
<ThresholdGuide bind:this={guide} profile={model?.profile} />
