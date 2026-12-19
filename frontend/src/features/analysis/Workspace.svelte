<script lang="ts">
  import { tr } from '../../i18n/locale';
  import { getBounds } from '../../shared/ui/bounds';
  import Modal from '../../shared/ui/Modal.svelte';
  import Segmented from '../../shared/ui/Segmented.svelte';
  import AnalysisStatus from './AnalysisStatus.svelte';
  import type { Analysis } from './analysis.svelte';
  import FileUpload from './FileUpload.svelte';

  interface Props {
    analysis: Analysis;
    onStart: () => void;
  }

  let { analysis, onStart }: Props = $props();

  const bounds = getBounds();

  let modal: Modal;
  let analysing = $state(false);

  export function open(): void {
    analysing = analysis.running;
    modal.open();
  }

  function choose(file: File): void {
    analysing = true;
    onStart();
    void analysis.choose(file);
  }
</script>

<Modal bind:this={modal} title={tr('DNA workspace')} icon="dna" width={bounds.height < 560 ? 650 : 520}>
  <div class="workspace">
    <Segmented
      label={tr('Workspace sections')}
      options={[tr('Upload'), tr('Analysis')]}
      bind:second={analysing} />

    {#if analysing}
      <AnalysisStatus {analysis} onView={() => modal.close()} />
    {:else}
      <FileUpload reportHint={analysis.reportHint} onChoose={choose} />
    {/if}

    <div class="privacy">
      <svg class="icon" aria-hidden="true">
        <use href="#privacy" />
      </svg>

      <span>{tr('DNA analysis stays in this browser and device')}</span>

      <a
        class="source-link"
        href="https://github.com/myancestry/dna"
        target="_blank"
        rel="noopener noreferrer">
        <svg class="icon" aria-hidden="true">
          <use href="#github" />
        </svg>

        {tr('Source code')}

        <svg class="icon" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M6 18 18 6M7 6h11v11" />
        </svg>
      </a>
    </div>
  </div>
</Modal>
