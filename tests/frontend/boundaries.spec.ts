import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { studyIds } from '../../frontend/src/domain/published-references';
import { testReport } from '../fixtures/report';
import { button, fits, go, load, test } from './ui';

test('empty, one-base and high-precision reports remain exportable', async ({ page }) => {
  await go(page);
  for (const size of [0, 1, 123456789]) {
    const r = testReport();
    r.config.min_length_bp = 1;
    r.src.assembly = 'undocumented';
    r.segments = size ? [{ chromosome: 1, start: 1, end: size, marker_count: 1 }] : [];
    r.total_roh_bp = size;
    r.denominator_bp = 500000000;
    r.denominator = { kind: 'provided', length_bp: r.denominator_bp };
    r.f_roh = size / r.denominator_bp;
    r.homozygous_snps = 1000000000;
    await load(page, r);
    await expect(page.locator('#filter option:checked')).toHaveText('0.000001 Mb');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export').click()]);
    const data = (await readFile(await download.path())).toString('latin1');
    expect(data).toContain('/Count 2');
    expect(data).toContain('0.000001 Mb');
    await page.locator('#info button').click();
    await expect(page.locator('dialog[open]')).toContainText('Chromosome 1');
    await page.keyboard.press('Escape');
    if (size) {
      await button(page, 'Positions').click();
      await page.locator('.chr').nth(1).click();
      await expect(page.locator('#info')).toContainText('0 runs');
      await button(page, 'Totals').click();
    }
  }
});

test('the pie handles an empty input, an unmeasured range and repeated keyboard selection', async ({
  page
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await go(page);
  await button(page, 'ROH').click();
  await expect(page.locator('#pie')).toHaveText('—');
  const r = testReport();
  r.config.min_length_bp = 1000000;
  r.segments = [{ chromosome: 1, start: 1, end: 1100000, marker_count: 111 }];
  r.total_roh_bp = r.segments[0].end;
  r.f_roh = r.total_roh_bp / r.denominator_bp;
  await load(page, r);
  await button(page, 'ROH').click();
  const path = page.locator('#pie path');
  await expect(path).toHaveCount(1);
  await path.click();
  await expect(path).toHaveAttribute('aria-pressed', 'true');
  await path.click();
  await path.press('a');
  await expect(path).toHaveAttribute('aria-pressed', 'false');
  await path.press('Space');
  await expect(path).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#hist button.link').click();
  await expect(page.locator('dialog[open]')).toContainText('111');
  await page.keyboard.press('Escape');
  await path.press('Space');
  await page.locator('#hist button.link').click();
  await expect(page.locator('dialog[open]')).toContainText('Qualifying runs');
  await page.keyboard.press('Escape');
  await page.locator('#filter').selectOption('10000000');
  await expect(page.locator('#pie')).toContainText('No runs');
  await expect(page.locator('#run-stats dd').last()).toHaveText('—');
  await fits(page);
});

test('source tables distinguish SD, sample size and absent dispersion', async ({ page }) => {
  await go(page);
  await load(page);
  await button(page, 'Compare results').click();
  for (const [mode, header] of [
    ['lengthHalf', 'SD (Mb)'],
    ['lengthFive', 'SD (Mb)'],
    ['overHalfMb', 'Mean F-ROH'],
    ['lengthEurope', 'Mean total (Mb)'],
    ['overOneHalfMb', 'n']
  ]) {
    await page.locator('.comparison-tools select').selectOption(mode);
    if (header === 'SD (Mb)') {
      await expect(page.locator('.globalrow small').first()).toContainText('SD');
    }
    await button(page, 'Sources').click();
    const dialog = page.getByRole('dialog', { name: 'Reference statistics' });
    await expect(dialog).toBeVisible();
    const table = dialog.locator('table');
    for (let i = 0; i < 5 && !(await table.isVisible()); i++) {
      await dialog.getByRole('button', { name: /^(Next|View table)$/ }).click();
    }
    await expect(table.locator('th')).toContainText([header]);
    await page.keyboard.press('Escape');
  }
});

test('only published means are available before and after report changes, resizing and tab switches', async ({
  page
}) => {
  const requests: string[] = [];
  page.on('request', req => {
    if (/references\.json/.test(req.url())) {
      requests.push(req.url());
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  const selector = page.locator('.comparison-tools select');
  const expectPublications = async () => {
    await expect(selector.locator('optgroup')).toHaveAttribute('label', 'Published means');
    expect(
      await selector
        .locator('option')
        .evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))
    ).toEqual(studyIds);
    await expect(page.locator('.comparison input')).toHaveCount(0);
    await expect(page.locator('.comparison')).not.toContainText(
      /Compatible analyses|Matched cohorts|Two reports/
    );
  };
  await button(page, 'Compare').click();
  await expectPublications();
  await expect(page.locator('.your-row')).toHaveCount(0);
  const report = {
    ...testReport(),
    engine_revision: 'a'.repeat(40),
    upstream_revision: 'b'.repeat(40),
    roh_maf_min: 0,
    marker_panel_sha256: 'c'.repeat(64)
  };
  await load(page, report);
  await button(page, 'Compare').click();
  await expectPublications();
  await selector.selectOption('lengthEurope');
  await button(page, 'Summary').click();
  await button(page, 'Compare').click();
  await expect(selector).toHaveValue('lengthEurope');
  await page.setViewportSize({ width: 1366, height: 768 });
  await button(page, 'Compare results').click();
  await expect(selector).toHaveValue('lengthEurope');
  await expectPublications();
  await button(page, 'Close').click();
  await load(page, { ...report, segments: [], f_roh: 0, total_roh_bp: 0 });
  await button(page, 'Compare results').click();
  await expect(selector).toHaveValue('overHalfMb');
  await expect(page.locator('.your-row strong')).toHaveText('0.00%');
  await expectPublications();
  expect(requests).toEqual([]);
});
