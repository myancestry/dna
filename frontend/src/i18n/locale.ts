import { fromStore, writable } from 'svelte/store';
import { type Choice, direction, type Language, pageTitle, resolveLocale, supported } from './languages.ts';

type Messages = typeof import('./de.json');
type Message = keyof Messages;
interface Locale {
  choice: Choice;
  language: Language;
  region: string;
  messages?: Messages;
}
function loadMessages(language: Exclude<Language, 'en'>) {
  const loaders = import.meta.glob<Messages>('./*.json', { import: 'default' });
  return loaders[`./${language}.json`]();
}

const store = writable<Locale>({ choice: 'auto', language: 'en', region: 'en', messages: undefined });
export const locale = fromStore(store);
const key = 'mydna-language';
let version = 0;

export function tr(key: Message, ...args: (string | number)[]): string {
  const template = locale.current.messages?.[key] ?? key;
  return args.length ? template.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)])) : template;
}
export function localize(value: string) {
  const dict = locale.current.messages;
  return dict && Object.hasOwn(dict, value) ? dict[value as Message] : value;
}
export function issue(value: string) {
  if (!locale.current.messages) {
    return value;
  }
  const plink = /^PLINK 2 ROH execution failed \(exit ([-0-9]+)\)/.exec(value);
  if (plink) {
    return tr('PLINK 2 failed (exit {0}).', plink[1]);
  }
  const size = /^(Input|JSON report) exceeds (\d+) MiB\.$/.exec(value);
  if (size) {
    return tr('{0} exceeds {1} MiB.', localize(size[1]), size[2]);
  }
  if (value.startsWith('This viewer opens MyDNA JSON reports. ')) {
    return (
      tr('This viewer opens MyDNA JSON reports.') +
      ' ' +
      localize(value.slice('This viewer opens MyDNA JSON reports. '.length))
    );
  }
  return localize(value);
}

function pageBase() {
  const base = document.querySelector('base') ?? document.createElement('base');
  base.href = new URL(base.getAttribute('href') ?? './', location.href).href;
  if (!base.isConnected) {
    document.head.prepend(base);
  }
  return base.href;
}
let root: string | undefined;
export async function chooseLanguage(choice: Choice, persist = true) {
  const request = ++version;
  let { language, region } = resolveLocale(choice, navigator.languages);
  let messages: Messages | undefined;
  try {
    if (language !== 'en') {
      messages = await loadMessages(language);
    }
  } catch {
    if (persist) {
      return false;
    }
    language = 'en';
    region = 'en';
    choice = 'auto';
  }
  if (request !== version) {
    return true;
  }
  store.set({ choice, language, region, messages });
  document.documentElement.lang = language;
  document.documentElement.dir = direction(language);
  document.title = pageTitle(tr('Shared Ancestry'));
  if (persist) {
    try {
      if (choice === 'auto') {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, choice);
      }
    } catch {}
  }
  if (root) {
    const url = new URL(`${language}/`, root);
    url.search = location.search;
    url.hash = location.hash;
    try {
      history.replaceState({ ...history.state, mydnaAuto: choice === 'auto' }, '', url);
    } catch {}
  }
  return true;
}

export async function setupLanguage(hosted: boolean) {
  const route = document.documentElement.dataset.language;
  root = hosted && /^https?:$/.test(location.protocol) ? pageBase() : undefined;
  let preferred: string | null = null;
  try {
    preferred = localStorage.getItem(key);
  } catch {}
  const choice =
    supported(route) && !history.state?.mydnaAuto ? route : supported(preferred) ? preferred : 'auto';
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
