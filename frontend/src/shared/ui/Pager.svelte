<script lang="ts">
  import { tr } from '../../i18n/locale';

  let { page = $bindable(), total, next }: { page: number; total: number; next?: string } = $props();
</script>

{#if total > 1}
  <div class="row dialog-foot">
    <button type="button" class="subtle" disabled={!page} onclick={() => page--}>{tr('Previous')}</button>
    <span class="hint">{page + 1} / {total}</span>
    <button type="button" class="subtle" disabled={page + 1 >= total} onclick={() => page++}>
      {next ?? tr('Next')}
    </button>
  </div>
{/if}
