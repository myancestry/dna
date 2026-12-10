<script lang="ts">
  import { tick } from 'svelte';
  import { type Choice, codes, languages } from '../i18n/languages';
  import { chooseLanguage, locale, tr } from '../i18n/locale';
  import { fmt } from '../shared/format/numbers';

  let open = $state(false),
    failed = $state(false);
  let container: HTMLDivElement, trigger: HTMLButtonElement;
  const choices: Choice[] = ['auto', ...codes];
  let query = $state(''),
    height = $state(window.innerHeight),
    index = $state(0);
  const english = new Intl.DisplayNames('en', { type: 'language' });
  const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const results = $derived.by(() => {
    const term = normalize(query.trim());
    if (!term) {
      return choices;
    }
    if (codes.some(code => code === term)) {
      return codes.filter(code => code === term);
    }
    return codes.filter(code => normalize(`${languages[code]} ${english.of(code)}`).includes(term));
  });
  const size = $derived(height < 360 ? 4 : height < 465 ? 8 : 12);
  const pages = $derived(Math.max(1, Math.ceil(results.length / size)));
  const page = $derived(Math.min(Math.floor(index / size), pages - 1));
  const visible = $derived(results.slice(page * size, (page + 1) * size));
  function close() {
    index = 0;
    query = '';
    open = false;
    failed = false;
  }
  function outside(e: Event) {
    if (open && !e.composedPath().includes(container)) {
      close();
    }
  }
  async function select(choice: Choice) {
    if (await chooseLanguage(choice)) {
      if (!open) {
        return;
      }
      close();
      trigger.focus();
    } else {
      failed = open;
    }
  }
  async function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      close();
      trigger.focus();
      return;
    }
    if (e.target instanceof HTMLInputElement) {
      if (e.key === 'Enter' && results.length) {
        e.preventDefault();
        await select(visible[0]);
        return;
      }
      if (e.key === 'Home' || e.key === 'End') {
        return;
      }
    }
    if (!results.length || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      return;
    }
    e.preventDefault();
    open = true;
    const current = Number((e.target as HTMLElement).dataset.index ?? -1);
    const n = results.length;
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? n - 1
          : e.key === 'ArrowDown'
            ? (current + 1) % n
            : current <= 0
              ? n - 1
              : current - 1;
    index = next;
    await tick();
    container.querySelector<HTMLButtonElement>(`[data-index="${next}"]`)?.focus();
  }
</script>

<svelte:window bind:innerHeight={height} onpointerdown={outside} onfocusin={outside} />
<div class="language" bind:this={container}>
  <button
    class="plain language-trigger"
    type="button"
    bind:this={trigger}
    aria-label={tr('Language')}
    title={tr('Language')}
    aria-expanded={open}
    aria-controls="languages"
    onclick={() => {
      if (open) {
        close();
      } else {
        open = true;
      }
    }}
    onkeydown={keydown}>
    <svg class="icon" aria-hidden="true"><use href="#globe" /></svg>
    <span>{locale.current.language.toUpperCase()}</span>
  </button>
  <div class="language-menu" role="group" aria-label={tr('Language')} id="languages" hidden={!open}>
    {#if open}
      <input
        type="search"
        id="language-filter"
        autocomplete="off"
        spellcheck="false"
        placeholder={tr('Search languages')}
        aria-label={tr('Search languages')}
        bind:value={query}
        oninput={() => {
          index = 0;
          failed = false;
        }}
        onkeydown={keydown} />
      <div class="language-grid">
        {#each visible as choice, i (choice)}
          <button
            type="button"
            data-index={page * size + i}
            lang={choice === 'auto' ? undefined : choice}
            aria-pressed={locale.current.choice === choice}
            onkeydown={keydown}
            onclick={() => select(choice)}>
            {choice === 'auto' ? tr('Automatic') : languages[choice]}
            {#if choice === locale.current.choice}<svg class="icon" aria-hidden="true">
                <use href="#check" />
              </svg>{/if}
          </button>
        {:else}<p>{tr('No entries available.')}</p>{/each}
      </div>
      {#if pages > 1}<div class="language-pages">
          <button
            type="button"
            aria-label={tr('Previous')}
            disabled={!page}
            onclick={() => (index = (page - 1) * size)}
            onkeydown={keydown}>
            ‹
          </button>
          <span aria-live="polite" dir="ltr">{tr('{0} of {1}', fmt(page + 1), fmt(pages))}</span>
          <button
            type="button"
            aria-label={tr('Next')}
            disabled={page === pages - 1}
            onclick={() => (index = (page + 1) * size)}
            onkeydown={keydown}>
            ›
          </button>
        </div>{/if}
    {/if}
    {#if failed}<p role="alert">{tr('Language unavailable. Try again.')}</p>{/if}
  </div>
</div>
