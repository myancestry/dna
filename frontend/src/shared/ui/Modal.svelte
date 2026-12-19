<script lang="ts">
  import type { Snippet } from 'svelte';
  import { tr } from '../../i18n/locale';
  import { getBounds } from './bounds';

  type Icon = 'dna' | 'book' | 'chart' | 'globe' | 'file';

  interface Props {
    title: string;
    children: Snippet;
    width?: number;
    icon?: Icon;
  }

  let { title, children, width = 510, icon = 'book' }: Props = $props();

  const titleId = $props.id();
  const bounds = getBounds();

  let element: HTMLDialogElement;
  let height = $state(0);

  let panelWidth = $derived(Math.min(width, Math.max(312, bounds.width - 24)));

  let scale = $derived(
    Math.max(0.01, Math.min(1, (bounds.width - 12) / panelWidth, (bounds.height - 12) / Math.max(1, height)))
  );

  export function open(): void {
    if (!element.open) {
      element.showModal();
    }
  }

  export function close(): void {
    element.close();
  }
</script>

<dialog
  bind:this={element}
  bind:offsetHeight={height}
  aria-labelledby={titleId}
  style:width={`${panelWidth}px`}
  style:--zoom={scale}>
  <div class="dialog-head">
    <span class="dialog-icon">
      <svg class="icon" aria-hidden="true">
        <use href={`#${icon}`} />
      </svg>
    </span>

    <h2 id={titleId}>{title}</h2>

    <button type="button" class="dismiss" aria-label={tr('Close')} title={tr('Close')} onclick={close}>
      <svg class="icon" aria-hidden="true">
        <use href="#close" />
      </svg>
    </button>
  </div>

  {@render children()}
</dialog>
