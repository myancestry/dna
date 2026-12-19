import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { capturePdf } from '../fixtures/pdf';
import { button, fits, go, load, reportsOnly, test } from './ui';

async function choose(page: Page, name: string): Promise<void> {
  await page.locator('.language-trigger').click();
  await button(page, name).click();
  await expect(page.locator('#languages')).toBeHidden();
}

test('changing language keeps the report, active minimum, comparison and theme in memory', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  await load(page);

  await button(page, 'Dark mode').click();
  await page.locator('#filter').selectOption({ label: '1.5 Mb' });
  await button(page, 'Compare').click();

  const requests: string[] = [];

  page.on('request', (request) => {
    if (
      request.isNavigationRequest() ||
      request.method() !== 'GET' ||
      reportsOnly()
    ) {
      requests.push(request.url());
    }
  });

  const url = page.url();

  await choose(page, 'Deutsch');

  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#filter option:checked')).toHaveText('1,5 Mb');

  await expect(page.locator('.inline-standing')).toContainText(
    'Über allen 21 Kohortenmitteln',
  );

  await expect(page.locator('.reference-mode')).toHaveValue('overOneHalfMb');

  const location = new URL(page.url());

  if (reportsOnly()) {
    expect(page.url()).toEqual(url);
  } else {
    expect(location.pathname).toMatch(/\/de\/$/);
  }

  await button(page, 'Übersicht').click();
  await expect(page.locator('#froh')).toHaveText('3,95 %');
  await expect(page.locator('#totals dd').first()).toHaveText('20');

  await button(page, 'Zur Mindestlänge').click();
  await expect(page.locator('.threshold-guide strong')).toHaveText('≥ 1,5 Mb');

  await expect(page.locator('.threshold-guide p').first()).toContainText(
    'Orkney',
  );

  await button(page, 'Schließen').click();
  await choose(page, 'English (UK)');

  await expect(page.locator('#filter option:checked')).toHaveText('1.5 Mb');
  await expect(page.locator('#froh')).toHaveText('3.95%');

  expect(requests).toEqual([]);
});

test('German PDF uses the active filter, localized numbers, language and embedded umlauts', async ({
  page,
}) => {
  await go(page);
  await load(page);

  await page.locator('#filter').selectOption({ label: '1.5 Mb' });
  await choose(page, 'Deutsch');

  const pdf = await capturePdf(button(page, 'PDF herunterladen'), 1.5);

  expect(pdf).toContain('/Lang (de)');
  expect(pdf).toContain('ROH ab 1,5 Mb');
  expect(pdf).toContain('/Subject (Gemeinsame Abstammung)');

  const fonts: Record<string, { uni: Record<string, number> }> = JSON.parse(
    await readFile('frontend/src/features/journal/fonts.json', 'utf8'),
  );

  for (const [font, value] of [
    ['s', 'Längste (Mb)'],
    ['b', 'Alle Autosomen'],
    ['t', '620.000'],
    ['t', '3,95'],
  ]) {
    const hex = Array.from(value, (char) =>
      fonts[font].uni[char].toString(16).padStart(2, '0'),
    ).join('');

    expect(pdf).toContain(`<${hex}> Tj`);
  }

  expect(pdf).not.toContain('private-report');
});

test('language menu allows keyboard selection and automatic mode when storage is blocked', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get(): never {
        throw new DOMException('blocked', 'SecurityError');
      },
    });

    Object.defineProperty(navigator, 'languages', {
      get: () => ['eo-FR', 'de-AT'],
    });
  });

  await go(page);

  const trigger = button(page, 'Sprache');

  await trigger.focus();
  await page.keyboard.press('ArrowDown');
  await expect(button(page, 'Automatisch')).toBeFocused();

  await page.keyboard.press('End');
  await expect(button(page, 'Te reo Māori')).toBeFocused();

  await page.keyboard.press('Home');

  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('ArrowDown');
  }

  await expect(button(page, 'Deutsch')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await choose(page, 'English (UK)');
  await expect(page.locator('h1')).toHaveText('Shared Ancestry');

  await choose(page, 'Automatic');
  await expect(page.locator('h1')).toHaveText('Gemeinsame Abstammung');

  await trigger.click();
  await page.locator('h1').click({ position: { x: 1, y: 5 } });
  await expect(page.locator('#languages')).toBeHidden();
});

test('German mobile, landscape and desktop sections fit without scrolling', async ({
  page,
}) => {
  await go(page);
  await load(page);
  await choose(page, 'Deutsch');

  for (const [width, height] of [
    [280, 420],
    [320, 465],
    [375, 667],
    [390, 844],
    [500, 275],
    [568, 320],
    [735, 550],
    [1080, 650],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await fits(page);

    await button(page, 'Sprache').click();
    await expect(page.locator('#languages')).toBeInViewport({ ratio: 0.99999 });
    await page.keyboard.press('Escape');

    for (const tab of await page.locator('#views button:visible').all()) {
      await tab.click();
      await fits(page);
    }

    await expect(button(page, 'Berichtshilfe')).toHaveCount(0);

    const summary = button(page, 'Übersicht');

    if (await summary.isVisible()) {
      await summary.click();
    }

    await button(page, 'Zur Mindestlänge').click();

    await expect(
      page.getByRole('dialog', { name: 'F-ROH nach Mindestlänge' }),
    ).toBeVisible();

    await fits(page);
    await page.keyboard.press('Escape');
  }
});

test('a manual language survives a fresh start and Automatic clears the preference', async ({
  page,
}) => {
  await go(page);
  await choose(page, 'Deutsch');

  await go(page);
  await expect(page.locator('h1')).toHaveText('Gemeinsame Abstammung');

  await choose(page, 'Automatisch');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');

  expect(
    await page.evaluate(() => localStorage.getItem('FreeDNA-language')),
  ).toBeNull();
});

test('a blocked canvas leaves the displayed report and manual language intact', async ({
  page,
}) => {
  await go(page);
  await load(page);
  await choose(page, '日本語');

  await page.evaluate(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
    });
  });

  await page.locator('#export').click();
  await expect(page.getByRole('dialog', { name: 'PDF' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('#froh')).toHaveText('4.14%');
});

test('English editions keep the active report and use regional spellings', async ({
  page,
}) => {
  await go(page);
  await load(page);

  for (const [label, code, theme, word] of [
    ['English (UK)', 'en-GB', 'Colour theme', 'analysed'],
    ['English (US)', 'en-US', 'Color theme', 'analyzed'],
  ]) {
    await choose(page, label);
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.locator('#theme')).toHaveAttribute('aria-label', theme);
    await expect(page.locator('#score p')).toContainText(word);
    await expect(page.locator('#froh')).toHaveText('4.14%');
  }
});

test('British English keeps old English links working', {
  tag: '@hosted',
}, async ({ page }) => {
  await page.goto('/en/?view=map#result');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await expect(page.locator('#theme')).toHaveAttribute(
    'aria-label',
    'Colour theme',
  );
  await expect(page).toHaveURL('/en-GB/?view=map#result');
});
