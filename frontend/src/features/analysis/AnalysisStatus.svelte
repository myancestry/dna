<script lang="ts">
  import { issue, localize, tr } from '../../i18n/locale';
  import { percent } from '../../shared/format/numbers';
  import type { Analysis } from './analysis.svelte';

  interface Props {
    analysis: Analysis;
    onView: () => void;
  }

  let { analysis, onView }: Props = $props();

  const { progress, phase, filename, stages, shown, running, failure, report } = $derived(analysis);

  let expanded = $state(false);

  const displayName = $derived(shown > 0 || running || failure ? filename : localize(filename));
</script>

<section class="analysis-status" aria-label={tr('Analysis status')}>
  <div class="status-panel">
    <div class="row">
      <strong aria-live="polite">{localize(phase)}</strong>
      <strong>{percent(progress)}</strong>
    </div>

    <div
      class="progress-track"
      role="progressbar"
      aria-label={tr('Analysis progress')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}>
      <div style:width={`${progress}%`}></div>
    </div>

    <div class="file-info" title={displayName}>{displayName}</div>
  </div>

  {#if failure}
    <p class="console" role="alert">{issue(failure)}</p>
  {/if}

  <div class="row log-heading">
    <h3>
      {running ? localize(stages[shown] ?? tr('Preparing results')) : tr('Analysis details')}
    </h3>

    <button type="button" class="text-button" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
      {expanded ? tr('Collapse') : tr('Expand')}

      <svg class="icon" aria-hidden="true">
        <use href="#down" />
      </svg>
    </button>
  </div>

  {#if expanded}
    <ol class="timeline">
      {#each stages as stage, index}
        <li class={{ done: index < shown, current: index === shown && running }}>
          <span class="stage-icon">
            {#if index < shown}
              <svg class="icon" aria-label={tr('Complete')} role="img">
                <use href="#check" />
              </svg>
            {/if}
          </span>

          {localize(stage)}
        </li>
      {/each}
    </ol>
  {/if}

  {#if report}
    <button type="button" class="primary view-results" onclick={onView}>
      {tr('View results')}
    </button>
  {/if}
</section>
