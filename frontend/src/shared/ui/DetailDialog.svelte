<script lang="ts">
  import { tr } from '../../i18n/locale';
  import { getBounds } from './bounds';
  import Citation from './Citation.svelte';
  import { type Detail, paginateNotes, wrapRows } from './detail';
  import Modal from './Modal.svelte';
  import Pager from './Pager.svelte';

  const bounds = getBounds();

  let modal: Modal;
  let content = $state.raw<Detail>({ title: '' });
  let page = $state(0);

  let notes = $derived(paginateNotes(content.notes ?? []));
  let rows = $derived(wrapRows(content.rows ?? []));

  let capacity = $derived(
    Math.max(2, Math.min(12, Math.floor((bounds.height - 190) / (bounds.width < 500 ? 60 : 47))))
  );

  let total = $derived(Math.max(1, notes.length + Math.ceil(rows.length / capacity)));

  let start = $derived((page - notes.length) * capacity);

  $effect(() => {
    if (page >= total) {
      page = total - 1;
    }
  });

  export function open(detail: Detail): void {
    content = detail;
    page = 0;
    modal.open();
  }
</script>

<Modal bind:this={modal} title={content.title} icon={rows.length > 0 ? 'file' : 'book'} width={680}>
  {#if page < notes.length}
    <div class="dialog-notes" aria-live="polite">
      {#each notes[page] as text}
        <p>{text}</p>
      {/each}

      {#if content.citations}
        <div class="citations">
          <b>{tr('Sources')}</b>

          {#each content.citations as id}
            <Citation {id} />
          {/each}
        </div>
      {/if}
    </div>
  {:else if rows.length > 0}
    <table aria-label={content.title}>
      <thead>
        <tr>
          {#each content.headers ?? [] as column}
            <th scope="col">{column}</th>
          {/each}
        </tr>
      </thead>

      <tbody>
        {#each rows.slice(start, start + capacity) as row}
          <tr>
            {#each row as cell}
              <td>{cell}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p>{tr('No entries available.')}</p>
  {/if}

  {#if content.sourceUrl}
    {const zip = $derived(content.sourceUrl.startsWith('data:application/zip;'))}

    <a
      class="source-link"
      href={content.sourceUrl}
      download={zip ? 'FreeDNA-Updated.zip' : undefined}
      target={zip ? undefined : '_blank'}
      rel="noopener noreferrer">
      {tr('Source code')}
      <span aria-hidden="true">{zip ? '↓' : '↗'}</span>
    </a>
  {/if}

  <Pager bind:page {total} next={page === notes.length - 1 ? tr('View table') : tr('Next')} />
</Modal>
