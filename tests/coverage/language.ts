import { expect, type Page } from '@playwright/test';
import {
  codes,
  isEnglish,
  type Language,
  languages,
} from '../../frontend/src/i18n/languages';

export async function languageEdges(page: Page, code: Language): Promise<void> {
  const blocked: Language = code === 'it' ? 'es-ES' : 'it';
  const trigger = page.locator('.language-trigger');
  const input = page.locator('#language-filter');

  await page.route(`**/${blocked}-*.js`, (route) => route.abort());
  await page.setViewportSize({ width: 650, height: 340 });

  await trigger.focus();
  await trigger.press('ArrowDown');

  await expect(page.locator('.language-grid button')).toHaveCount(4);

  await page.keyboard.press('End');

  await expect(page.locator(`[data-index="${codes.length}"]`)).toBeFocused();

  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');

  await expect(input).toBeHidden();

  await trigger.press('ArrowDown');

  const arrows = page.locator('.language-pages button');

  await expect(page.locator('.language-grid button')).toHaveCount(4);

  await page.setViewportSize({ width: 650, height: 420 });

  await expect(page.locator('.language-grid button')).toHaveCount(8);

  await arrows.last().click();
  await arrows.first().click();
  await page.locator('#filter').focus();

  await expect(input).toBeHidden();

  await trigger.click();
  await input.fill('?');
  await input.press('ArrowDown');
  await input.press('Enter');
  await input.fill('Spanish');
  await input.press('Home');
  await input.press('End');

  await expect(page.locator('.language-grid button')).toHaveText([
    languages['es-ES'],
    languages['es-419'],
  ]);

  await input.fill(blocked);
  await input.press('Enter');

  await expect(page.locator('#languages [role=alert]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', code);

  await trigger.click();
  await trigger.click();
  await input.fill(code);

  await page.locator('.language-grid button').evaluate((button) => {
    (button as HTMLButtonElement).click();

    const languageTrigger =
      document.querySelector<HTMLButtonElement>('.language-trigger');

    if (!languageTrigger) {
      throw new Error('Language button missing');
    }

    languageTrigger.click();
  });

  await expect(input).toBeHidden();

  await page.setViewportSize({ width: 1366, height: 768 });

  // An unsupported script must fall through to the next browser preference.
  const variants = {
    en: 'en-GB',
    'en-US': 'en-US',
    es: 'es-ES',
    'es-ES': 'es-ES',
    'es-MX': 'es-419',
    pt: 'pt-BR',
    'pt-BR': 'pt-BR',
    'pt-PT': 'pt-PT',
    'no-NO': 'nb',
    'pa-IN': 'pa-Guru',
    'pa-PK': 'pnb',
    'pa-Guru-PK': 'pa-Guru',
    'pa-Arab-IN': 'pnb',
    'lah-PK': 'pnb',
    'pa-Latn': code,
    'kmr-TR': 'ku',
    'ku-Latn': 'ku',
    'ku-Arab': code,
  } satisfies Record<string, Language>;

  const result = await page.evaluate(
    async ({ code, blocked, english, tags }) => {
      const api: typeof import('./browser') = await import(
        new URL('language-suite.js', document.baseURI).href
      );

      const { chooseLanguage, issue, tr, setupLanguage, resolveLocale } = api;

      const initial = issue('Input exceeds 7 MiB.');
      const expected = tr('{0} exceeds {1} MiB.', api.localize('Input'), 7);

      await chooseLanguage('ar');

      const rtl = document.documentElement.dir;

      await chooseLanguage('en-GB');

      const plain = issue('Input exceeds 7 MiB.');

      await chooseLanguage(english ? 'de' : code);

      const diagnostics = [
        issue('PLINK 2 ROH execution failed (exit -42).'),
        issue('JSON report exceeds 8 MiB.'),
        issue('This viewer opens FreeDNA JSON reports. Select a JSON report.'),
        issue('constructor'),
      ];

      const messages = [
        tr('PLINK 2 failed (exit {0}).', -42),
        tr('{0} exceeds {1} MiB.', tr('JSON report'), 8),
        `${tr('This viewer opens FreeDNA JSON reports.')} ${tr('Select a JSON report.')}`,
        'constructor',
      ];

      await chooseLanguage(blocked, false);

      const fallback = document.documentElement.lang;

      await chooseLanguage('auto');

      window.dispatchEvent(new Event('languagechange'));

      const slow = chooseLanguage(english ? 'fr' : code);

      await chooseLanguage('en-GB');
      await slow;

      const winner = document.documentElement.lang;

      window.dispatchEvent(new Event('languagechange'));

      await chooseLanguage(code);

      document.documentElement.dataset.language = code;

      await setupLanguage(true);

      delete document.documentElement.dataset.language;

      await setupLanguage(false);

      return {
        rtl,
        initial,
        expected,
        plain,
        diagnostics,
        messages,
        fallback,
        winner,
        final: document.documentElement.lang,
        saved: {
          en: api.savedLanguage('en', ['en-US']),
          es: api.savedLanguage('es', ['en-GB', 'es-MX']),
          pt: api.savedLanguage('pt', ['pt-PT']),
        },
        variants: Object.fromEntries(
          tags.map((tag) => [tag, resolveLocale('auto', [tag, code]).language]),
        ),
        unsupported: resolveLocale('auto', []).language,
      };
    },
    { code, blocked, english: isEnglish(code), tags: Object.keys(variants) },
  );

  expect(result.initial).toBe(result.expected);
  expect(result.plain).toBe('Input exceeds 7 MiB.');
  expect(result.diagnostics).toEqual(result.messages);

  expect(result).toMatchObject({
    rtl: 'rtl',
    fallback: 'en-GB',
    winner: 'en-GB',
    final: code,
    saved: { en: 'en-GB', es: 'es-419', pt: 'pt-PT' },
    variants,
    unsupported: 'en-GB',
  });

  await expect(page.locator('#filter')).toHaveValue('1500000');
}
