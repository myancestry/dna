<script lang="ts">
  import { tick } from 'svelte';
  import { type Choice, codes, type Language, languages } from '../i18n/languages';
  import { chooseLanguage, locale, tr } from '../i18n/locale';
  import { fmt } from '../shared/format/numbers';

  let open = $state(false);
  let failed = $state(false);
  let container: HTMLDivElement;
  let trigger: HTMLButtonElement;

  const choices: Choice[] = ['auto', ...codes];

  let query = $state('');
  let height = $state(window.innerHeight);
  let index = $state(0);

  const english = new Intl.DisplayNames('en', { type: 'language' });

  const names: Partial<Record<Language, string>> = {
    'en-GB': 'British English UK United Kingdom Great Britain',
    'en-US': 'American English US USA United States',
    gd: 'Scottish Gaelic Scots Gaelic Gàidhlig na h-Alba',
    zu: 'Zulu isiZulu',
    mai: 'Maithili मैथिली',
    su: 'Sundanese Basa Sunda',
    'pa-Guru': 'Eastern Punjabi Panjabi Gurmukhi Punjabi India pa-IN',
    eu: 'Basque Euskara Euskera',
    ku: 'Kurdish Kurmanji Northern Kurdish Latin Kurmancî kmr ku-Latn کوردی',
    'es-ES': 'European Spanish Spain Castellano',
    'es-419': 'Latin American Spanish Latin Spanish Latinoamérica América Latina',
    'pt-BR': 'Brazilian Portuguese Brazil',
    'pt-PT': 'European Portuguese Portugal',
    be: 'Belarusian Belarussian',
    sco: 'Scots Lowland Scots',
    ga: 'Irish Gaelic',
    yi: 'Yiddish ייִדיש יידיש',
    ceb: 'Cebuano Bisaya Sugboanon',
    or: 'Odia Oriya',
    my: 'Burmese Myanmar',
    af: 'Afrikaans Afrikans',
    si: 'Sinhala Sinhalese',
    pcm: 'Nigerian Pidgin Naija',
    pnb: 'Western Punjabi Panjabi Shahmukhi pa-Arab',
    fil: 'Filipino Tagalog tl',
    arz: 'Egyptian Arabic Masri العربية المصرية',
    apc: 'Levantine Arabic Shami',
    apd: 'Sudanese Arabic',
    yue: 'Cantonese Yue Chinese 廣東話 广东话 粤语',
    wuu: 'Wu Chinese Shanghainese 吳語 上海话'
  };

  const normalize = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

  const results = $derived.by(() => {
    const term = normalize(query.trim());

    if (!term) {
      return choices;
    }

    const exact = codes.filter(
      code => code.toLowerCase() === term || code.toLowerCase().startsWith(`${term}-`)
    );

    if (exact.length) {
      return exact;
    }

    return codes.filter(code =>
      normalize(`${languages[code]} ${english.of(code)} ${names[code] ?? ''}`).includes(term)
    );
  });

  const size = $derived.by(() => {
    if (height < 360) {
      return 4;
    }

    if (height < 465) {
      return 8;
    }

    return 12;
  });

  const pages = $derived(Math.max(1, Math.ceil(results.length / size)));
  const page = $derived(Math.min(Math.floor(index / size), pages - 1));
  const visible = $derived(results.slice(page * size, (page + 1) * size));

  function close(): void {
    index = 0;
    query = '';
    open = false;
    failed = false;
  }

  function outside(event: Event): void {
    if (open && !event.composedPath().includes(container)) {
      close();
    }
  }

  async function select(choice: Choice): Promise<void> {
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

  async function keydown(event: KeyboardEvent): Promise<void> {
    if (event.key === 'Escape' && open) {
      close();
      trigger.focus();

      return;
    }

    if (event.target instanceof HTMLInputElement) {
      if (event.key === 'Enter' && results.length > 0) {
        event.preventDefault();
        await select(visible[0]);

        return;
      }

      if (event.key === 'Home' || event.key === 'End') {
        return;
      }
    }

    if (results.length === 0 || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();
    open = true;

    const current = Number((event.target as HTMLElement).dataset.index ?? -1);
    const count = results.length;

    let next: number;

    switch (event.key) {
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      case 'ArrowDown':
        next = (current + 1) % count;
        break;
      default:
        next = current <= 0 ? count - 1 : current - 1;
        break;
    }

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
    <svg class="icon" aria-hidden="true">
      <use href="#globe" />
    </svg>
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
        {#each visible as choice, offset (choice)}
          <button
            type="button"
            data-index={page * size + offset}
            dir="auto"
            lang={choice === 'auto' ? undefined : choice}
            aria-pressed={locale.current.choice === choice}
            onkeydown={keydown}
            onclick={() => select(choice)}>
            {choice === 'auto' ? tr('Automatic') : languages[choice]}

            {#if choice === locale.current.choice}
              <svg class="icon" aria-hidden="true">
                <use href="#check" />
              </svg>
            {/if}
          </button>
        {:else}
          <p>{tr('No entries available.')}</p>
        {/each}
      </div>

      {#if pages > 1}
        <div class="language-pages">
          <button
            type="button"
            aria-label={tr('Previous')}
            disabled={page === 0}
            onclick={() => (index = (page - 1) * size)}
            onkeydown={keydown}>
            ‹
          </button>

          <span aria-live="polite" dir="ltr">
            {tr('{0} of {1}', fmt(page + 1), fmt(pages))}
          </span>

          <button
            type="button"
            aria-label={tr('Next')}
            disabled={page === pages - 1}
            onclick={() => (index = (page + 1) * size)}
            onkeydown={keydown}>
            ›
          </button>
        </div>
      {/if}
    {/if}

    {#if failed}
      <p role="alert">{tr('Language unavailable. Try again.')}</p>
    {/if}
  </div>
</div>
