import type { Language } from '../../i18n/languages.ts';
import { locale } from '../../i18n/locale.ts';

// Some browsers ship only a subset of ICU locales. These secondary
// number formats preserve the digits, grouping and decimal separators.
const numberFallback: Partial<Record<Language, string>> = {
  be: 'ru-BY',
  gd: 'en-GB',
  zu: 'en-US',
  mai: 'en-US',
  su: 'id',
  ku: 'tr',
  eu: 'tr',
  ln: 'nl-NL',
  my: 'en-US-u-nu-mymr',
  ne: 'en-IN-u-nu-deva',
  or: 'en-IN',
};

function formatters(
  region: string,
  language: Language,
): {
  integer: Intl.NumberFormat['format'];
  digits: Intl.NumberFormat['format'];
  fixed: Intl.NumberFormat['format'][];
  percent: Intl.NumberFormat['format'];
  detailed: Intl.NumberFormat['format'];
  short: Intl.NumberFormat['format'];
} {
  const fallback = numberFallback[language];
  let locales: string | string[] = fallback ? [region, fallback] : region;
  // Some browsers recognise Punjabi but omit Indian digit grouping.
  if (
    language === 'pa-Guru' &&
    new Intl.NumberFormat(region).format(1234567) === '1,234,567'
  ) {
    locales = 'en-IN';
  }
  const number = (
    options: Intl.NumberFormatOptions,
  ): Intl.NumberFormat['format'] => {
    const { format } = new Intl.NumberFormat(locales, options);
    // Basque percentages have a leading sign and a non-breaking space.
    if (language === 'eu' && options.style === 'percent') {
      return (value: Parameters<Intl.NumberFormat['format']>[0]) =>
        format(value).replace(/^%\s*/, '%\u00a0');
    }
    return format;
  };

  const digits = number({
    useGrouping: false,
    maximumFractionDigits: 6,
  });

  const fixed = [1, 2].map((places) =>
    number({
      useGrouping: false,
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    }),
  );

  const percent = number({
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return {
    integer: number({ maximumFractionDigits: 6 }),
    digits,
    fixed,
    percent,
    detailed: number({
      style: 'percent',
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }),
    short: number({ style: 'percent', maximumFractionDigits: 2 }),
  };
}

let previous = '';
let formats: ReturnType<typeof formatters>;

function active(): ReturnType<typeof formatters> {
  const { region, language } = locale.current;

  if (previous !== region) {
    formats = formatters(region, language);
    previous = region;
  }

  return formats;
}

export const fmt = (n: number): string => active().integer(n);

export const pct = (n: number): string => active().percent(n);

export const detailedPct = (n: number): string => active().detailed(n);

export const percent = (n: number): string => active().short(n / 100);

export const decimal = (n: number): string => active().digits(n);

export const range = (value: string): string =>
  value.replace(/\d+(?:\.\d+)?/g, (match) => decimal(Number(match)));

export const fixed = (n: number, places: 1 | 2 = 2): string =>
  active().fixed[places - 1](n);

export const mb = (n: number): string => `${fixed(n / 1_000_000)} Mb`;
