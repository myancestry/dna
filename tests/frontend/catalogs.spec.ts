import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { studyIds } from '../../frontend/src/domain/published-references';
import { thresholds } from '../../frontend/src/domain/roh';
import { codes, isEnglish, languages } from '../../frontend/src/i18n/languages';
import { languageEdges } from '../coverage/language';
import { capturePdf } from '../fixtures/pdf';
import { measured, testReport } from '../fixtures/report';
import { fits, go, reportsOnly, test } from './ui';

const fonts: Record<string, { uni: Record<string, number> }> = JSON.parse(
  await readFile('frontend/src/features/journal/fonts.json', 'utf8'),
);

const hex = (value: string): string =>
  Buffer.from(value, 'utf16le').swap16().toString('hex');

function pdfLabel(face: string, value: string): string {
  const glyphCodes = Array.from(value, (char) => fonts[face].uni[char]);

  return glyphCodes.some((code) => code === undefined)
    ? `/ActualText <FEFF${hex(value)}>`
    : `<${glyphCodes.map((code) => code.toString(16).padStart(2, '0')).join('')}> Tj`;
}

for (const code of codes) {
  test(
    `locale ${code} keeps the selected threshold across upload, export and switching`,
    { tag: `@locale-${code}` },
    async ({ page }, info) => {
      const tag =
        code === 'nb' ? 'no-NO' : new Intl.Locale(code).maximize().baseName;

      const rtl = [
        'ar',
        'he',
        'fa',
        'ur',
        'arz',
        'pnb',
        'apc',
        'apd',
        'yi',
      ].includes(code);

      await page.setViewportSize({ width: 390, height: 844 });

      await page.addInitScript((tag) => {
        Object.defineProperty(navigator, 'languages', {
          value: ['invalid tag', 'eo', tag, 'en'],
        });

        localStorage.setItem('FreeDNA-language', 'constructor');
      }, tag);

      await go(page);

      const html = page.locator('html');

      await expect(html).toHaveAttribute('lang', code);
      await expect(html).toHaveAttribute('dir', rtl ? 'rtl' : 'ltr');

      if (!reportsOnly()) {
        expect(new URL(page.url()).pathname.endsWith(`/${code}/`)).toBe(true);
      }

      const title = 'Shared Ancestry';

      const labels: Record<string, string> = isEnglish(code)
        ? { [title]: title, 'Published means': 'Published means' }
        : JSON.parse(await readFile(`frontend/src/i18n/${code}.json`, 'utf8'));

      await expect(page.locator('h1')).toHaveText(labels[title]);

      const subtitle = labels['Ancestry Analysis'] ?? 'Ancestry Analysis';
      const site = `FreeDNA | ${subtitle}`;

      await expect(page).toHaveTitle(site);
      await expect(page.locator('.brand span')).toHaveText([
        'FreeDNA',
        subtitle,
      ]);

      if (!reportsOnly()) {
        const response = await page.request.get(new URL('./', page.url()).href);

        expect(await response.text()).toContain(`<title>${site}</title>`);
      }

      const action = reportsOnly()
        ? 'Open a FreeDNA report'
        : 'Upload DNA file';

      await expect(page.locator('.select-file')).toHaveText(
        labels[action] ?? action,
      );

      for (const [width, height] of [
        [320, 465],
        [500, 275],
        [1080, 650],
      ]) {
        await page.setViewportSize({ width, height });
        await fits(page);
      }

      await page.setViewportSize({ width: 390, height: 844 });

      const report = testReport();

      await page.locator('.upload-trigger').click();

      const source = page.getByRole('link', {
        name: labels['Source code'] ?? 'Source code',
        exact: true,
      });

      await expect(source).toBeInViewport({ ratio: 1 });

      await expect(source).toHaveAttribute(
        'href',
        'https://github.com/myancestry/dna',
      );

      await expect(source).toHaveAttribute('target', '_blank');
      await expect(source).toHaveAttribute('rel', 'noopener noreferrer');

      await fits(page);

      await page.locator('.upload input[type=file]').setInputFiles({
        name: 'private-name.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(report)),
      });

      await page.locator('.view-results').click();

      const filter = page.locator('#filter');

      await filter.selectOption('1500000');

      // Use Node's full locale data as an independent reference when
      // the browser might have omitted data for this language.
      const formatted = [
        'be',
        'ln',
        'my',
        'ne',
        'or',
        'gd',
        'zu',
        'mai',
        'su',
        'pa-Guru',
        'eu',
        'ku',
      ].includes(code)
        ? new Intl.NumberFormat(tag, {
            style: 'percent',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }).format(measured(report, 1.5))
        : await page.evaluate(
            ({ tag, fraction }) =>
              new Intl.NumberFormat(tag, {
                style: 'percent',
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }).format(fraction),
            { tag, fraction: measured(report, 1.5) },
          );

      await expect(page.locator('#froh')).toHaveText(formatted);
      await fits(page);

      const pdf = await capturePdf(page.locator('#export'), 1.5);

      expect(pdf).toContain(`/Lang (${code})`);
      expect(pdf).toContain('/Count 2');
      expect(pdf).not.toContain('private-name');

      expect(
        pdf.includes(`/Title (${site} - `) ||
          pdf.includes(`/Title <FEFF${hex(`${site} - `)}`),
      ).toBe(true);

      for (const [face, label] of [
        ['i', subtitle],
        ['s', `/   ${subtitle}`],
      ]) {
        expect(pdf.split(pdfLabel(face, label))).toHaveLength(3);
      }

      const heading = pdfLabel('t', labels[title]);

      if (heading.startsWith('/ActualText')) {
        expect(pdf).toContain(heading);
        expect(pdf).toContain('/ImageMask true');
      }

      await page.setViewportSize({ width: 320, height: 465 });
      await fits(page);

      const guides = page.locator('.threshold-source');
      const shares = await page.locator('.threshold-value').allTextContents();

      await expect(guides).toHaveCount(thresholds.length);

      for (const [i, threshold] of thresholds.entries()) {
        const summary = isEnglish(code)
          ? threshold.meaning
          : (labels[threshold.meaning] ?? threshold.meaning);

        const description = `${labels[threshold.category] ?? threshold.category} - ${summary}`;

        await expect(guides.nth(i)).toHaveAttribute('title', description);

        await expect(page.locator('.threshold-row').nth(i)).toHaveAttribute(
          'title',
          description,
        );

        await guides.nth(i).click();

        await expect(page.locator('.threshold-guide p').first()).toHaveText(
          summary,
        );

        await expect(page.locator('.threshold-share')).toHaveText(shares[i]);

        await expect(page.locator('.threshold-guide h3')).toHaveText(
          labels[threshold.category] ?? threshold.category,
        );

        await expect(
          page.locator('.threshold-guide .citations .citation'),
        ).toHaveCount(
          threshold.sources.length + ('context' in threshold ? 1 : 0),
        );

        await expect(
          page.locator('.threshold-guide .founder-note .citation'),
        ).toHaveCount(0);

        await fits(page);
        await page.keyboard.press('Escape');
      }

      await expect(filter).toHaveValue('1500000');

      for (const tab of await page.locator('#views button:visible').all()) {
        await tab.click();
        await fits(page);
      }

      const groups = page.locator('.comparison-tools optgroup');
      const group = groups.first();

      await expect(groups.last()).toHaveAttribute(
        'label',
        labels['Direct comparison'] ?? 'Direct comparison',
      );

      await expect(group).toHaveAttribute('label', labels['Published means']);
      await expect(group.locator('option')).toHaveCount(studyIds.length);

      await expect(page.locator('.comparison-tools select')).toHaveValue(
        'overOneHalfMb',
      );

      await page.setViewportSize({ width: 1366, height: 768 });
      await fits(page);

      const trigger = page.locator('.language-trigger');
      const search = page.locator('#language-filter');

      await trigger.click();
      await search.fill(isEnglish(code) ? 'de' : 'en-GB');
      await search.press('Enter');

      await expect(html).toHaveAttribute(
        'lang',
        isEnglish(code) ? 'de' : 'en-GB',
      );

      await expect(page).toHaveTitle(
        `FreeDNA | ${isEnglish(code) ? 'Abstammungsanalyse' : 'Ancestry Analysis'}`,
      );

      await trigger.click();
      await search.fill(code.toUpperCase());
      await page.locator(`#languages button[lang="${code}"]`).click();

      await expect(html).toHaveAttribute('lang', code);
      await expect(filter).toHaveValue('1500000');
      await expect(page.locator('#froh')).toHaveText(formatted);
      await expect(page.locator('h1')).toHaveText(labels[title]);
      await expect(page).toHaveTitle(site);
      await expect(page.locator('.brand-section')).toHaveText(subtitle);

      expect(
        await page.evaluate(() => localStorage.getItem('FreeDNA-language')),
      ).toBe(code);

      if (info.project.name === 'coverage') {
        await languageEdges(page, code);
      }
    },
  );
}

test('search by native or English name, accents, no matches, pagination and arrow wrap', async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await go(page);

  const trigger = page.locator('.language-trigger');

  await trigger.click();

  const field = page.locator('#language-filter');

  await field.fill(' ?? ');
  await field.press('Enter');
  await field.press('ArrowUp');

  await expect(page.locator('.language-grid')).toHaveText(
    'No entries available.',
  );

  for (const value of ['  espanol ', 'Spanish', 'Español', 'es']) {
    await field.fill(value);

    await expect(page.locator('.language-grid button')).toHaveText([
      languages['es-ES'],
      languages['es-419'],
    ]);
  }

  await field.press('Home');
  await field.press('End');
  await field.fill('');

  const nav = page.locator('.language-pages button');

  await nav.last().click();
  await nav.first().click();
  await expect(nav.first()).toBeDisabled();

  await field.press('ArrowUp');
  await expect(page.locator(`[lang="${codes.at(-1)}"]`)).toBeFocused();

  await page.setViewportSize({ width: 1080, height: 650 });
  await expect(page.locator('.language-pages span')).toHaveText('9 of 9');
  await expect(page.locator(`[lang="${codes.at(-1)}"]`)).toBeFocused();

  await page.keyboard.press('Home');
  await page.keyboard.press('End');

  await page.setViewportSize({ width: 568, height: 320 });
  await expect(page.locator('.language-pages span')).toHaveText('25 of 25');
  await expect(page.locator(`[lang="${codes.at(-1)}"]`)).toBeFocused();

  await page.keyboard.press('ArrowUp');
  await expect(page.locator(`[lang="${codes.at(-2)}"]`)).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-index="0"]')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});
