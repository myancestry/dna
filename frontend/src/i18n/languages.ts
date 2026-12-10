export const languages = {
  en: 'English',
  es: 'Español',
  de: 'Deutsch',
  ja: '日本語',
  fr: 'Français',
  pt: 'Português',
  ru: 'Русский',
  it: 'Italiano',
  nl: 'Nederlands',
  pl: 'Polski',
  tr: 'Türkçe',
  id: 'Bahasa Indonesia',
  zh: '简体中文',
  fa: 'فارسی',
  cs: 'Čeština',
  vi: 'Tiếng Việt',
  ko: '한국어',
  ar: 'العربية',
  uk: 'Українська',
  hu: 'Magyar',
  sv: 'Svenska',
  ro: 'Română',
  el: 'Ελληνικά',
  da: 'Dansk',
  fi: 'Suomi',
  he: 'עברית',
  sk: 'Slovenčina',
  th: 'ไทย',
  bg: 'Български',
  hr: 'Hrvatski',
  nb: 'Norsk bokmål',
  sr: 'Српски',
  lt: 'Lietuvių',
  sl: 'Slovenščina',
  ca: 'Català',
  bn: 'বাংলা',
  et: 'Eesti',
  lv: 'Latviešu',
  hi: 'हिन्दी',
  az: 'Azərbaycanca',
  bs: 'Bosanski',
  ms: 'Bahasa Melayu',
  ka: 'ქართული',
  uz: 'Oʻzbekcha',
  is: 'Íslenska',
  mk: 'Македонски',
  sq: 'Shqip',
  hy: 'Հայերեն',
  kk: 'Қазақша',
  mn: 'Монгол'
} as const;
export const pageTitle = (section: string) => `MyDNA | ${section}`;
export type Language = keyof typeof languages;
export const direction = (language: Language) => (['ar', 'fa', 'he'].includes(language) ? 'rtl' : 'ltr');
export type Choice = Language | 'auto';
export const codes = Object.keys(languages) as Language[];
export const supported = (key?: string | null): key is Language => !!key && Object.hasOwn(languages, key);

export function resolveLocale(choice: Choice, preferences: readonly string[]) {
  for (const tag of preferences) {
    try {
      const region = new Intl.Locale(tag);
      const language = region.language === 'no' ? 'nb' : region.language;
      if (supported(language) && (choice === 'auto' || choice === language)) {
        return { language, region: region.baseName };
      }
    } catch {}
  }
  const language = choice === 'auto' ? 'en' : choice;
  return { language, region: language };
}
