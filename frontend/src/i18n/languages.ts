export const languages = {
  'en-GB': 'English (UK)',
  'en-US': 'English (US)',
  'es-ES': 'Español (España)',
  'es-419': 'Español (Latinoamérica)',
  de: 'Deutsch',
  ja: '日本語',
  fr: 'Français',
  'pt-PT': 'Português (Portugal)',
  'pt-BR': 'Português (Brasil)',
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
  mn: 'Монгол',
  ur: 'اردو',
  pcm: 'Naijá',
  arz: 'مصري',
  mr: 'मराठी',
  te: 'తెలుగు',
  sw: 'Kiswahili',
  ha: 'Hausa',
  pnb: 'پنجابی (شاہ مکھی)',
  fil: 'Tagalog',
  ta: 'தமிழ்',
  yue: '粵語',
  wuu: '吴语',
  am: 'አማርኛ',
  jv: 'Basa Jawa',
  gu: 'ગુજરાતી',
  kn: 'ಕನ್ನಡ',
  apc: 'العربية الشامية',
  apd: 'العربية السودانية',
  yo: 'Yorùbá',
  bho: 'भोजपुरी',
  be: 'Беларуская',
  sco: 'Scots',
  ga: 'Gaeilge',
  cy: 'Cymraeg',
  mt: 'Malti',
  yi: 'ייִדיש',
  ceb: 'Sinugbuanong Binisaya',
  af: 'Afrikaans',
  ne: 'नेपाली',
  si: 'සිංහල',
  so: 'Soomaali',
  ml: 'മലയാളം',
  my: 'မြန်မာဘာသာ',
  ln: 'Lingála',
  or: 'ଓଡ଼ିଆ',
  gd: 'Gàidhlig',
  zu: 'isiZulu',
  mai: 'मैथिली',
  su: 'Basa Sunda',
  'pa-Guru': 'ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ)',
  eu: 'Euskara',
  ku: 'Kurdî (Kurmancî)',
  mi: 'Te reo Māori',
} as const;

export type Language = keyof typeof languages;
export type English = Extract<Language, 'en-GB' | 'en-US'>;

export const isEnglish = (language: Language): language is English =>
  language === 'en-GB' || language === 'en-US';

export type Choice = Language | 'auto';

export const codes = Object.keys(languages) as Language[];

export const pageTitle = (section: string): string => `FreeDNA | ${section}`;

export const direction = (language: Language): 'rtl' | 'ltr' =>
  ['ar', 'fa', 'he', 'ur', 'pnb', 'arz', 'apc', 'apd', 'yi'].includes(language)
    ? 'rtl'
    : 'ltr';

export const supported = (key?: string | null): key is Language =>
  Boolean(key) && Object.hasOwn(languages, key as string);

// Retain saved choices and links from before these catalogues were split.
export const legacyLocales = { en: 'en-GB', es: 'es-ES', pt: 'pt-BR' } as const;

export function savedLanguage(
  key: string | null | undefined,
  preferences: readonly string[],
): Language | undefined {
  // Previously saved English choices used British spelling.
  if (key === 'en') {
    return legacyLocales.en;
  }

  if (key === 'es' || key === 'pt') {
    const tags = preferences.filter(
      (tag) => tag.split('-')[0].toLowerCase() === key,
    );
    return resolveLocale('auto', [...tags, legacyLocales[key]]).language;
  }

  return supported(key) ? key : undefined;
}

export function resolveLocale(
  choice: Choice,
  preferences: readonly string[],
): { language: Language; region: string } {
  for (const tag of preferences) {
    try {
      const region = new Intl.Locale(tag);
      const code = region.language;

      let language = code;

      if (code === 'en') {
        language = region.region === 'US' ? 'en-US' : 'en-GB';
      } else if (code === 'es') {
        language =
          region.region &&
          !['ES', 'GQ', 'EA', 'IC', 'PH'].includes(region.region)
            ? 'es-419'
            : 'es-ES';
      } else if (code === 'pt') {
        language = region.region && region.region !== 'BR' ? 'pt-PT' : 'pt-BR';
      } else if (code === 'no') {
        language = 'nb';
      } else if (code === 'lah') {
        language = 'pnb';
      } else if (code === 'pa') {
        // An explicit script takes precedence over the country.
        const script =
          region.script ?? (region.region === 'PK' ? 'Arab' : 'Guru');
        language =
          script === 'Arab' ? 'pnb' : script === 'Guru' ? 'pa-Guru' : code;
      } else if (code === 'kmr') {
        language = 'ku';
      } else if (code === 'ku' && region.script && region.script !== 'Latn') {
        continue;
      }

      if (supported(language) && (choice === 'auto' || choice === language)) {
        return { language, region: region.baseName };
      }
    } catch {}
  }

  const language = choice === 'auto' ? 'en-GB' : choice;

  return { language, region: language };
}
