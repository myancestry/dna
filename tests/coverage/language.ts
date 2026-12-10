import { expect, type Page } from '@playwright/test';
import type { Language } from '../../frontend/src/i18n/languages';

export async function languageEdges(page: Page, code: Language) {
  const blocked: Language = code === 'it' ? 'es' : 'it';
  const trigger = page.locator('.language-trigger');
  const input = page.locator('#language-filter');
  await page.route(`**/${blocked}-*.js`, r => r.abort());
  await page.setViewportSize({ width: 650, height: 340 });
  await trigger.focus();
  await trigger.press('ArrowDown');
  await expect(page.locator('.language-grid button')).toHaveCount(4);
  await page.keyboard.press('End');
  await expect(page.locator('[data-index="50"]')).toBeFocused();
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
  await expect(page.locator('.language-grid button')).toHaveText('Español');
  await input.fill(blocked);
  await input.press('Enter');
  await expect(page.locator('#languages [role=alert]')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', code);
  await trigger.click();
  await trigger.click();
  await input.fill(code);
  await page.locator('.language-grid button').evaluate(button => {
    (button as HTMLButtonElement).click();
    const trigger = document.querySelector<HTMLButtonElement>('.language-trigger');
    if (!trigger) {
      throw Error('Language button missing');
    }
    trigger.click();
  });
  await expect(input).toBeHidden();
  await page.setViewportSize({ width: 1366, height: 768 });
  const result = await page.evaluate(
    async ({ code, blocked }) => {
      const api: typeof import('./browser') = await import(
        new URL('language-suite.js', document.baseURI).href
      );
      const { chooseLanguage, issue, tr, setupLanguage, resolveLocale } = api;
      const initial = issue('Input exceeds 7 MiB.');
      const expected = tr('{0} exceeds {1} MiB.', api.localize('Input'), 7);
      await chooseLanguage('ar');
      const rtl = document.documentElement.dir;
      await chooseLanguage('en');
      const plain = issue('Input exceeds 7 MiB.');
      await chooseLanguage(code === 'en' ? 'de' : code);
      const diagnostics = [
        issue('PLINK 2 ROH execution failed (exit -42).'),
        issue('JSON report exceeds 8 MiB.'),
        issue('This viewer opens MyDNA JSON reports. Select a JSON report.'),
        issue('constructor')
      ];
      const messages = [
        tr('PLINK 2 failed (exit {0}).', -42),
        tr('{0} exceeds {1} MiB.', tr('JSON report'), 8),
        `${tr('This viewer opens MyDNA JSON reports.')} ${tr('Select a JSON report.')}`,
        'constructor'
      ];
      await chooseLanguage(blocked, false);
      const fallback = document.documentElement.lang;
      await chooseLanguage('auto');
      window.dispatchEvent(new Event('languagechange'));
      const slow = chooseLanguage(code === 'en' ? 'fr' : code);
      await chooseLanguage('en');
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
        norwegian: resolveLocale('auto', ['no-NO']).language,
        unsupported: resolveLocale('auto', []).language
      };
    },
    { code, blocked } as const
  );
  expect(result.initial).toBe(result.expected);
  expect(result.plain).toBe('Input exceeds 7 MiB.');
  expect(result.diagnostics).toEqual(result.messages);
  expect(result).toMatchObject({
    rtl: 'rtl',
    fallback: 'en',
    winner: 'en',
    final: code,
    norwegian: 'nb',
    unsupported: 'en'
  });
  await expect(page.locator('#filter')).toHaveValue('1500000');
}
