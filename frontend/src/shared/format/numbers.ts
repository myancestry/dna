import { locale } from '../../i18n/locale.ts';

function formatters(region: string) {
  const number = (options: Intl.NumberFormatOptions) => new Intl.NumberFormat(region, options).format;
  const digits = number({ useGrouping: false, maximumFractionDigits: 6 });
  const fixed = [1, 2].map(digits =>
    number({ useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits })
  );
  const percent = number({ style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return {
    integer: number({ maximumFractionDigits: 6 }),
    digits,
    fixed,
    percent,
    short: number({ style: 'percent', maximumFractionDigits: 2 })
  };
}
let previous = '',
  formats: ReturnType<typeof formatters>;
function active() {
  const { region } = locale.current;
  if (previous !== region) {
    formats = formatters(region);
    previous = region;
  }
  return formats;
}
export const fmt = (n: number) => active().integer(n);
export const pct = (n: number) => active().percent(n);
export const percent = (n: number) => active().short(n / 100);
export const decimal = (n: number) => active().digits(n);
export const range = (value: string) => value.replace(/\d+(?:\.\d+)?/g, n => decimal(Number(n)));
export const fixed = (n: number, places: 1 | 2 = 2) => active().fixed[places - 1](n);
export const mb = (n: number) => `${fixed(n / 1e6)} Mb`;
