<script lang="ts">
  import { localize, tr } from '../../i18n/locale';
  import { acceptedFiles, limits, providers } from './files';

  interface Props {
    reportHint?: string;
    onChoose: (file: File) => void;
  }

  let { reportHint, onChoose }: Props = $props();

  let input: HTMLInputElement;
  let dragging = $state(false);

  function choose(files?: FileList | null): void {
    const file = files?.[0];

    input.value = '';

    if (file) {
      onChoose(file);
    }
  }

  function drop(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    choose(event.dataTransfer?.files);
  }
</script>

<section class="upload" aria-label={tr('Local files')}>
  <div
    class={['drop', { drag: dragging }]}
    role="group"
    aria-label={tr('DNA file drop zone')}
    ondragover={event => {
      event.preventDefault();
      dragging = true;
    }}
    ondragleave={() => (dragging = false)}
    ondrop={drop}>
    <svg class="icon" aria-hidden="true">
      <use href="#upload" />
    </svg>

    <strong>
      {reportHint ? tr('Open a FreeDNA report') : tr('Open a DNA file or report')}
    </strong>

    <span>
      {reportHint
        ? tr('JSON reports only - up to {0} MiB', limits.reportMiB)
        : tr('DNA up to {0} MiB - JSON up to {1} MiB', limits.rawMiB, limits.reportMiB)}
    </span>

    <input
      bind:this={input}
      type="file"
      accept={reportHint ? '.json' : acceptedFiles}
      hidden
      onchange={() => choose(input.files)} />

    <button type="button" class="primary" onclick={() => input.click()}>
      {tr('Browse files')}
    </button>

    <small>{tr('or drop a file here')}</small>
  </div>

  <div class="compatibility">
    <h3>
      {reportHint ? tr('Compatible kits in the full app') : tr('Compatible autosomal DNA files')}
    </h3>

    <dl>
      {#each providers as provider}
        <div>
          <dt>{provider.name}</dt>
          <dd>{provider.formats.join(' / ').toUpperCase()}</dd>
        </div>
      {/each}
    </dl>

    <p>
      {reportHint
        ? localize(reportHint)
        : tr('Extract archives first. Single-sample VCF files are also supported.')}
    </p>
  </div>
</section>
