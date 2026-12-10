<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { dashboard, type Inspect, minimums } from '../domain/dashboard';
  import { Analysis } from '../features/analysis/analysis.svelte';
  import type { Engine } from '../features/analysis/engine';
  import { formatLabel, limits } from '../features/analysis/files';
  import Workspace from '../features/analysis/Workspace.svelte';
  import Chromosomes from '../features/chromosomes/Chromosomes.svelte';
  import Comparison from '../features/comparison/Comparison.svelte';
  import { downloadJournal } from '../features/journal/download';
  import Froh from '../features/results/Froh.svelte';
  import Metrics from '../features/results/Metrics.svelte';
  import RohAnalysis from '../features/roh/RohAnalysis.svelte';
  import { localize, tr } from '../i18n/locale';
  import { decimal, percent } from '../shared/format/numbers';
  import { setBounds } from '../shared/ui/bounds';
  import DetailDialog from '../shared/ui/DetailDialog.svelte';
  import Icons from '../shared/ui/Icons.svelte';
  import * as details from './details';
  import Language from './Language.svelte';
  import Theme from './Theme.svelte';
  import { fitViewport, tabs, type View } from './view';

  let { engine }: { engine?: Engine } = $props();
  const analysis = new Analysis(untrack(() => engine));
  const reportsOnly = !!analysis.reportHint;
  const uploadText = $derived(reportsOnly ? tr('Open report') : tr('Upload DNA'));
  const input = $derived({
    label: reportsOnly ? tr('Open a MyDNA report') : tr('Upload DNA file'),
    hint: reportsOnly ? tr('JSON reports only · up to {0} MiB', limits.reportMiB) : formatLabel
  });
  const bounds = $state({ width: innerWidth, height: innerHeight });
  setBounds(bounds);
  let workspace: Workspace, detail: DetailDialog;
  let viewport = $derived(fitViewport(bounds.width, bounds.height));
  let size = $derived(viewport.size);
  let view = $state<View>('score');
  let visible = $derived(size === 'pair' && (view === 'hist' || view === 'stats') ? 'score' : view);
  let all = $derived(size === 'wide'),
    compact = $derived(size === 'one');
  let report = $derived(analysis.report);
  let available = $derived(minimums(report));
  let minimum = $derived(available[0]);
  let model = $derived(report ? dashboard(report, minimum) : null);
  let status = $derived(
    analysis.failure
      ? tr('File error')
      : analysis.running
        ? percent(analysis.progress)
        : (model?.assembly ?? tr('No file selected'))
  );
  const inspect: Inspect = (...args) => detail.open(details.inspect(...args));
  const openFile = () => workspace.open();
  $effect(() => {
    document.body.dataset.size = size;
    document.body.dataset.view = visible;
    document.body.classList.toggle('land', viewport.land);
  });
  function download() {
    if (!model) {
      return;
    }
    try {
      downloadJournal(model);
    } catch {
      detail.open({
        title: 'PDF',
        notes: [tr('The PDF could not be created. Check available browser memory and try again.')]
      });
    }
  }
  onDestroy(() => analysis.destroy());
</script>

<svelte:window ondragover={e => e.preventDefault()} ondrop={e => e.preventDefault()} />
<Icons />
<div id="frame" bind:clientWidth={bounds.width} bind:clientHeight={bounds.height}>
  <div
    id="stage"
    style:width={`${viewport.width}px`}
    style:height={`${viewport.height}px`}
    style:transform={`scale(${viewport.scale})`}>
    <header>
      <div class="wrap header-row">
        <div class="brand" dir="ltr">
          <svg aria-hidden="true" viewBox="0 0 36 36">
            <g transform="rotate(15 18 18)" stroke="currentColor" stroke-width="4.1" stroke-linecap="round">
              <path d="M4 14v8 M11 8v20 M18 3v30 M25 9v18 M32 15v6" />
            </g>
          </svg>
          <div class="brand-title">
            <span lang="en">MyDNA</span><span class="brand-section" dir="auto">{tr('Shared Ancestry')}</span>
          </div>
        </div>
        <span class="sample" title={analysis.filename} aria-live="polite">{status}</span>
        <div class="tools">
          <button
            type="button"
            class="upload-trigger"
            aria-label={uploadText}
            title={uploadText}
            onclick={openFile}>
            <svg class="icon" aria-hidden="true"><use href="#upload" /></svg><span>{uploadText}</span>
          </button>
          <Language />
          <Theme />
          <button
            type="button"
            id="export"
            class="action"
            disabled={!model}
            onclick={download}
            aria-label={tr('Download PDF')}
            title={tr('Download PDF')}>
            <svg class="icon" aria-hidden="true"><use href="#download" /></svg><span>PDF</span>
          </button>
        </div>
      </div>
    </header>
    <div class="wrap titlebar">
      <h1>{tr('Runs of homozygosity')}</h1>
      <span class="mobile-sample" title={analysis.filename}>{status}</span>
      <label for="filter">
        <span class="long">{tr('Minimum run length')}</span><span class="short">{tr('Minimum run')}</span>
      </label>
      <div class="picker">
        <select id="filter" aria-label={tr('Minimum run length')} disabled={!model} bind:value={minimum}>
          {#each available as bp}<option value={bp}>{decimal(bp / 1e6)} Mb</option>{/each}
        </select><svg class="icon" aria-hidden="true"><use href="#down" /></svg>
      </div>
    </div>
    <main class="wrap grid" aria-label={tr('ROH report')}>
      {#if all || visible === 'score'}
        <Froh {model} {input} {openFile} {inspect} select={bp => (minimum = bp)} />
      {/if}
      {#if all || (compact ? visible === 'hist' : visible === 'score')}
        {#key report}{#key minimum}<RohAnalysis {model} {compact} {inspect} />{/key}{/key}
      {/if}
      {#if all || (compact ? visible === 'stats' : visible === 'score')}
        <Metrics {model} onQc={() => report && detail.open(details.qc(report))} />
      {/if}
      {#if all || visible === 'map'}
        {#key report}<Chromosomes
            {model}
            {size}
            land={viewport.land}
            {inspect}
            contributions={() => model && detail.open(details.contributions(model))} />{/key}
      {/if}
      {#key report}
        <Comparison
          {report}
          {model}
          wide={all}
          visible={visible === 'compare'}
          onSources={study => detail.open(details.sources(study))} />
      {/key}
    </main>
    <nav class="wrap" id="views" aria-label={tr('Report sections')} hidden={all}>
      {#each tabs[size] as tab}
        <button type="button" aria-pressed={tab.value === visible} onclick={() => (view = tab.value)}>
          <svg class="icon" aria-hidden="true"><use href={`#${tab.icon}`} /></svg><span>
            {localize(tab.label)}
          </span>
        </button>
      {/each}
    </nav>
  </div>
</div>
<Workspace bind:this={workspace} {analysis} onStart={() => (view = 'score')} />
<DetailDialog bind:this={detail} />
