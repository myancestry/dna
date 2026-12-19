import { fromStore, writable } from 'svelte/store';
import {
  type Choice,
  direction,
  type English,
  isEnglish,
  type Language,
  pageTitle,
  resolveLocale,
  savedLanguage,
} from './languages.ts';

type Messages = typeof import('./de.json');
type Message = keyof Messages;

// The English editions share source strings. Only their differences
// need maintaining here when new features are added.
export const englishWording: Record<English, Partial<Messages>> = {
  'en-GB': {
    'Color theme': 'Colour theme',
    'Changing the minimum length changes which runs count toward F-ROH. The genotype breakdown':
      'Changing the minimum length changes which runs count towards F-ROH. The genotype breakdown',
  },
  'en-US': {
    Analysing: 'Analyzing',
    'Use the full FreeDNA app to analyse raw DNA files.':
      'Use the full FreeDNA app to analyze raw DNA files.',
    'Share of the analysed genome in runs ≥ {0} Mb':
      'Share of the analyzed genome in runs ≥ {0} Mb',
    'Each chromosome contributes to the same {0} denominator. Together they account for {1} of the analysed genome.':
      'Each chromosome contributes to the same {0} denominator. Together they account for {1} of the analyzed genome.',
  },
};

interface Locale {
  choice: Choice;
  language: Language;
  region: string;
  messages: Partial<Messages>;
}

function loadMessages(language: Exclude<Language, English>): Promise<Messages> {
  const loaders = import.meta.glob<Messages>('./*.json', {
    import: 'default',
  });

  return loaders[`./${language}.json`]();
}

const store = writable<Locale>({
  choice: 'auto',
  language: 'en-GB',
  region: 'en-GB',
  messages: englishWording['en-GB'],
});

export const locale = fromStore(store);

const storageKey = 'FreeDNA-language';

let version = 0;
let root: string | undefined;

export function tr(key: Message, ...args: (string | number)[]): string {
  const template = locale.current.messages[key] ?? key;

  return args.length > 0
    ? template.replace(/\{(\d+)\}/g, (_, index: string) =>
        String(args[Number(index)]),
      )
    : template;
}

export function localize(value: string): string {
  const dict = locale.current.messages;

  return Object.hasOwn(dict, value) ? (dict[value as Message] ?? value) : value;
}

export function issue(value: string): string {
  const plink = /^PLINK 2 ROH execution failed \(exit ([-0-9]+)\)/.exec(value);

  if (plink) {
    return tr('PLINK 2 failed (exit {0}).', plink[1]);
  }

  const size = /^(Input|JSON report) exceeds (\d+) MiB\.$/.exec(value);

  if (size) {
    return tr('{0} exceeds {1} MiB.', localize(size[1]), size[2]);
  }

  const prefix = 'This viewer opens FreeDNA JSON reports. ';

  if (value.startsWith(prefix)) {
    return (
      tr('This viewer opens FreeDNA JSON reports.') +
      ' ' +
      localize(value.slice(prefix.length))
    );
  }

  return localize(value);
}

function pageBase(): string {
  const base = document.querySelector('base') ?? document.createElement('base');

  base.href = new URL(base.getAttribute('href') ?? './', location.href).href;

  if (!base.isConnected) {
    document.head.prepend(base);
  }

  return base.href;
}

export async function chooseLanguage(
  choice: Choice,
  persist = true,
): Promise<boolean> {
  version += 1;

  const request = version;

  let { language, region } = resolveLocale(choice, navigator.languages);
  let messages: Partial<Messages>;

  try {
    messages = isEnglish(language)
      ? englishWording[language]
      : await loadMessages(language);
  } catch {
    if (persist) {
      return false;
    }

    language = 'en-GB';
    region = 'en-GB';
    messages = englishWording[language];
    choice = 'auto';
  }

  if (request !== version) {
    return true;
  }

  store.set({ choice, language, region, messages });

  document.documentElement.lang = language;
  document.documentElement.dir = direction(language);
  document.title = pageTitle(tr('Ancestry Analysis'));

  if (persist) {
    try {
      if (choice === 'auto') {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, choice);
      }
    } catch {}
  }

  if (root) {
    const url = new URL(`${language}/`, root);

    url.search = location.search;
    url.hash = location.hash;

    try {
      history.replaceState(
        { ...history.state, FreeDNAAuto: choice === 'auto' },
        '',
        url,
      );
    } catch {}
  }

  return true;
}

export async function setupLanguage(hosted: boolean): Promise<void> {
  const route = savedLanguage(
    document.documentElement.dataset.language,
    navigator.languages,
  );

  root = hosted && /^https?:$/.test(location.protocol) ? pageBase() : undefined;

  let preferred: string | null = null;

  try {
    preferred = localStorage.getItem(storageKey);
  } catch {}

  let choice: Choice = 'auto';

  const saved = savedLanguage(preferred, navigator.languages);

  if (route && !history.state?.FreeDNAAuto) {
    choice = route;
  } else if (saved) {
    choice = saved;
  }

  await chooseLanguage(choice, false);

  const startup = document.querySelector('.startup');

  if (startup?.lastChild?.nodeType === Node.TEXT_NODE) {
    startup.lastChild.textContent = tr('Preparing local analysis…');
  }

  addEventListener('languagechange', () => {
    if (locale.current.choice === 'auto') {
      void chooseLanguage('auto', false);
    }
  });
}
