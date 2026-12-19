<script module lang="ts">
  const tones = ['light', 'dark'] as const;

  type Tone = (typeof tones)[number];

  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const key = 'mydna-screen';

  function savedTheme(): Tone | undefined {
    try {
      const value = localStorage.getItem(key);

      return tones.find(tone => tone === value);
    } catch {
      return undefined;
    }
  }

  const saved = savedTheme();

  if (saved) {
    document.documentElement.dataset.theme = saved;
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { tr } from '../i18n/locale';

  let choice = $state(saved);
  let dark = $state(system.matches);

  const current = $derived(choice ?? (dark ? 'dark' : 'light'));

  function choose(tone: Tone): void {
    choice = tone;

    try {
      localStorage.setItem(key, tone);
    } catch {}
  }

  $effect(() => {
    const root = document.documentElement;

    root.dataset.theme = current;

    const background = getComputedStyle(root).getPropertyValue('--base').trim();

    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.content = background;
    }
  });

  onMount(() => {
    const sync = (): void => {
      dark = system.matches;
    };

    system.addEventListener('change', sync);

    return () => system.removeEventListener('change', sync);
  });
</script>

<div id="theme" role="group" aria-label={tr('Color theme')}>
  {#each tones as tone}
    {const label = $derived(tone === 'light' ? tr('Light') : tr('Dark'))}
    {const description = $derived(tone === 'light' ? tr('Light mode') : tr('Dark mode'))}

    <button
      type="button"
      aria-pressed={current === tone}
      aria-label={description}
      title={description}
      onclick={() => choose(tone)}>
      <svg class="icon" aria-hidden="true">
        <use href={`#${tone}`} />
      </svg>
      <span>{label}</span>
    </button>
  {/each}
</div>
