import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { testReport } from '../fixtures/report';
import { button, fits, go, load, openFile, reportsOnly, test } from './ui';

test('hosted and offline builds include both font notices and one complete license', async ({
  page,
}) => {
  await go(page);

  const bundled = reportsOnly()
    ? await page
        .locator('#font-licenses')
        .evaluate((node) => (node as HTMLTemplateElement).content.textContent)
    : await (
        await page.request.get(
          new URL(
            'Font-Licenses.txt',
            await page.evaluate(() => document.baseURI),
          ).href,
        )
      ).text();

  const original = await readFile('frontend/public/Font-Licenses.txt', 'utf8');

  expect(bundled?.trim()).toBe(original.trim());
  expect(original).toContain('The DM Sans Project Authors');
  expect(original).toContain('The Fraunces Project Authors');
  expect(original.match(/SIL OPEN FONT LICENSE Version 1\.1/g)).toHaveLength(1);
  expect(original.trim()).toMatch(/OTHER DEALINGS IN THE FONT SOFTWARE\.$/);
});

test('the header omits the main guide and keeps contextual help available', async ({
  page,
}) => {
  await go(page);

  const header = page.locator('header');
  const upload = reportsOnly() ? 'Open report' : 'Upload DNA';

  await expect(page.locator('#export')).toHaveText('PDF');
  await expect(button(page, 'Download PDF')).toBeDisabled();

  for (const [width, height] of [
    [320, 465],
    [568, 320],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });

    await expect(
      header.locator('.guide, [aria-label="Report guide"]'),
    ).toHaveCount(0);

    for (const name of [
      upload,
      'Language',
      'Light mode',
      'Dark mode',
      'Download PDF',
    ]) {
      await expect(
        header.getByRole('button', { name, exact: true }),
      ).toBeVisible();
    }

    await button(page, 'About minimum length').click();
    await expect(page.locator('.threshold-guide')).toBeVisible();
    await fits(page);

    await button(page, 'Next').click();
    await fits(page);

    await button(page, 'Previous').click();
    await page.keyboard.press('Escape');
  }
});

test('storage blocked by the browser does not prevent theme changes or local viewing', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get(): never {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });

  await go(page);
  await button(page, 'Dark mode').click();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await load(page);
  await expect(page.locator('#export')).toBeEnabled();
});

test('a slow obsolete JSON read cannot overwrite its replacement', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const read = File.prototype.text;

    File.prototype.text = async function (): Promise<string> {
      if (this.name === 'slow.json') {
        await new Promise<void>((resolve) => {
          window.addEventListener('release-first', () => resolve(), {
            once: true,
          });
        });
      }

      return read.call(this);
    };
  });

  await go(page);
  await openFile(page);

  const choose = (name: string, content: string): Promise<void> =>
    page.locator('.upload input').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(content),
    });

  await choose('slow.json', '{');
  await button(page, 'Upload').click();

  await choose('next.json', JSON.stringify(testReport()));
  await expect(button(page, 'View results')).toBeEnabled();

  await page.evaluate(() => window.dispatchEvent(new Event('release-first')));
  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText('4.14%');

  await openFile(page);
  await button(page, 'Analysis').click();

  await expect(page.locator('.file-info')).toHaveText('next.json');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('rejects malformed JSON and recovers when the same filename is selected again', async ({
  page,
}) => {
  await go(page);
  await openFile(page);

  const select = (buffer: Buffer): Promise<void> =>
    page.locator('.upload input').setInputFiles({
      name: 'repeat.json',
      mimeType: 'application/json',
      buffer,
    });

  await select(Buffer.from('{'));

  await expect(page.getByRole('alert')).toHaveText(
    'Could not read this JSON report.',
  );

  await button(page, 'Upload').click();
  await select(Buffer.from(JSON.stringify(testReport())));
  await button(page, 'View results').click();

  await expect(page.locator('#froh')).toHaveText('4.14%');
});

test('long quality-control metadata and chromosome tables remain paginated', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await go(page);

  const report = testReport();

  report.import = { ...report.import, note: 'x'.repeat(153) };

  await load(page, report);
  await button(page, 'QC').click();

  const dialog = page.locator('dialog[open]');

  await expect(dialog).toContainText('620,000');

  const values = await dialog
    .locator('tbody tr td:last-child')
    .allTextContents();

  expect(values.slice(-3)).toEqual([
    'x'.repeat(64),
    'x'.repeat(64),
    'x'.repeat(25),
  ]);

  await fits(page);
  await page.keyboard.press('Escape');

  await page.locator('#map .key button').click();
  await expect(dialog).toContainText('4.14%');

  await button(page, 'View table').click();
  await expect(dialog.locator('tbody tr').first()).toContainText('13.10 Mb');

  while (await button(page, 'Next').isEnabled()) {
    await button(page, 'Next').click();
  }

  await expect(
    dialog.locator('tbody tr').last().locator('td').first(),
  ).toHaveText('22');

  await fits(page);
  await page.keyboard.press('Escape');

  await page.locator('#score .on-score').click();
  await expect(dialog).toContainText('Denominator 2700 Mb');
});

test('PDF failure leaves the displayed report intact', async ({ page }) => {
  await go(page);
  await load(page);

  await page.evaluate(() => {
    URL.createObjectURL = (): never => {
      throw new Error('test allocation failure');
    };
  });

  await button(page, 'Download PDF').click();

  await expect(
    page.getByRole('dialog', { name: 'PDF', exact: true }),
  ).toContainText('could not be created');

  await page.keyboard.press('Escape');
  await expect(page.locator('#froh')).toHaveText('4.14%');
});

test('the drop zone ignores empty drags and accepts a local uppercase JSON file without navigating', async ({
  page,
}) => {
  await go(page);
  await openFile(page);

  const drop = page.getByRole('group', { name: 'DNA file drop zone' });
  const before = page.url();

  await drop.dispatchEvent('dragover');
  await expect(drop).toHaveClass(/drag/);

  await drop.dispatchEvent('dragleave');
  await expect(drop).not.toHaveClass(/drag/);

  await drop.dispatchEvent('drop');
  await expect(button(page, 'Browse files')).toBeEnabled();

  await drop.evaluate((el, report) => {
    const dataTransfer = new DataTransfer();

    dataTransfer.items.add(
      new File([JSON.stringify(report)], 'LOCAL.JSON', {
        type: 'application/json',
      }),
    );

    el.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }),
    );
  }, testReport());

  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText('4.14%');

  expect(page.url()).toBe(before);
});

test('rejects impossible marker counts, overlapping intervals and inconsistent scores before enabling PDF', async ({
  page,
}) => {
  await go(page);

  const r = testReport();

  const cases = [
    [{ ...r, homozygous_snps: Number.MAX_SAFE_INTEGER }, 'Not a valid DNA Kit'],
    [{ ...r, denominator_bp: r.denominator_bp + 1 }, 'Not a valid DNA Kit'],
    [
      {
        ...r,
        segments: [
          ...r.segments,
          { ...r.segments[0], start: r.segments[0].end },
        ],
      },
      'overlapping ROH',
    ],
    [{ ...r, f_roh: r.f_roh + 1e-7 }, 'Inconsistent ROH'],
  ] as const;

  await openFile(page);

  for (const [report, message] of cases) {
    await page.locator('.upload input').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(report)),
    });

    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.locator('#export')).toBeDisabled();

    await button(page, 'Upload').click();
  }
});
