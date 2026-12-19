import { readFile } from 'node:fs/promises';
import { expect, type Locator } from '@playwright/test';
import { prettyMb } from '../../frontend/src/domain/dashboard';
import { publishedCohorts } from '../../frontend/src/domain/published-references';
import { validate } from '../../frontend/src/domain/report';
import { thresholds } from '../../frontend/src/domain/roh';
import { sources } from '../../frontend/src/domain/sources';
import { fixture } from '../fixtures/genotypes.ts';
import { capturePdf } from '../fixtures/pdf';
import { measured, testReport } from '../fixtures/report';
import {
  button,
  fits,
  go,
  load,
  openFile,
  reportsOnly,
  selectReport,
  test,
} from './ui';

async function bounds(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`Expected a visible element ${locator}`);
  }
  return box;
}

test('upload shows the provider list and the available input types', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await go(page);
  await expect(page).toHaveTitle('FreeDNA | Ancestry Analysis');
  await expect(page.locator('.brand span')).toHaveText([
    'FreeDNA',
    'Ancestry Analysis',
  ]);
  await expect(page.locator('#hist .empty')).toHaveText(
    'Number of runs in each length range',
  );
  await expect(page.locator('#map .empty')).toHaveText(
    'Positions of runs across the 22 autosomes',
  );
  await expect(page.locator('.compare-summary')).toHaveText('Published means');
  await expect(page.locator('.select-file')).toHaveText(
    reportsOnly() ? 'Open a FreeDNA report' : 'Upload DNA file',
  );
  await expect(page.locator('#score p')).toHaveText(
    reportsOnly()
      ? 'JSON reports only - up to 32 MiB'
      : 'TXT - CSV - TSV - VCF - JSON',
  );
  if (!reportsOnly()) {
    await expect(page.locator('#stage')).not.toContainText(/open .*report/i);
  }
  await openFile(page);
  const dialog = page.getByRole('dialog', { name: 'DNA workspace' });
  await expect(dialog.locator('dt')).toHaveText([
    '23andMe',
    'AncestryDNA',
    'MyHeritage',
    'FamilyTreeDNA',
    'Living DNA',
  ]);
  await expect(dialog.locator('dd')).toHaveText([
    'TXT',
    'TXT',
    'CSV / TXT',
    'CSV',
    'TXT / TSV',
  ]);
  await expect(dialog.locator('input')).toHaveAttribute(
    'accept',
    reportsOnly() ? '.json' : '.txt,.csv,.tsv,.vcf,.json',
  );
  await expect(dialog).toContainText(
    reportsOnly() ? 'JSON reports only' : 'Extract archives first',
  );
  await expect(dialog).toContainText(
    'DNA analysis stays in this browser and device',
  );
  await fits(page);
  await page.keyboard.press('Escape');
  await expect(
    button(page, reportsOnly() ? 'Open report' : 'Upload DNA'),
  ).toBeFocused();
});
for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
  [1080, 650],
  [1024, 600],
  [768, 1024],
  [735, 550],
  [430, 932],
  [390, 844],
  [375, 667],
  [620, 680],
  [320, 568],
  [320, 465],
  [280, 420],
  [844, 390],
  [568, 320],
  [500, 275],
  [3000, 345],
]) {
  test(`sections fit ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await go(page);
    await load(page);
    await expect(page.locator('.brand-section')).toBeVisible();
    await expect(page.locator('.threshold-row')).toHaveCount(6);
    const mobile = await button(page, 'ROH').isVisible();
    const tablet = await button(page, 'Genome').isVisible();
    await fits(page);
    if (mobile) {
      await expect(page.locator('#hist')).toHaveCount(0);
      const summary = await bounds(page.locator('#score'));
      expect((await bounds(page.locator('#profile'))).y).toBeGreaterThanOrEqual(
        summary.y + summary.height,
      );
      await button(page, 'ROH').click();
      await expect(page.locator('#profile')).toHaveCount(0);
      await expect(page.locator('#run-stats')).toContainText('4.65 Mb');
    } else {
      const score = await bounds(page.locator('#score'));
      const hist = await bounds(page.locator('#hist'));
      expect(hist.x).toBeCloseTo(score.x, 0);
      expect(hist.width).toBeCloseTo(score.width, 0);
      expect(hist.y).toBeGreaterThanOrEqual(score.y + score.height);
      await button(page, 'Composition').click();
    }
    await expect(page.locator('#groups button')).toHaveCount(6);
    await expect(page.locator('#pie path')).toHaveCount(5);
    await expect(page.locator('#histogram button b')).toHaveText([
      '0',
      '4',
      '6',
      '4',
      '7',
      '3',
    ]);
    await expect(page.locator('#groups button').nth(1)).toContainText('16.67%');
    await fits(page);
    await page.locator('#groups button').nth(1).click();
    await expect(page.locator('#pie path').first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#histogram .muted-group')).toHaveCount(5);
    await page
      .locator(mobile ? '#hist' : 'dialog[open]')
      .getByRole('button', { name: 'Details', exact: true })
      .click();
    await expect(
      page.getByRole('dialog', { name: '1–1.5 Mb runs - 4' }),
    ).toBeVisible();
    await fits(page);
    await page.keyboard.press('Escape');
    if (!mobile) {
      await button(page, 'Close').click();
    }
    if (mobile) {
      await button(page, 'SNPs').click();
    }
    await expect(page.locator('.number')).toHaveText('620,000');
    await fits(page);
    if (mobile || tablet) {
      await button(page, mobile ? 'Map' : 'Genome').click();
    }
    await expect(page.locator('#tracks')).toBeVisible();
    await fits(page);
    const next = button(page, 'Next chromosomes');
    for (
      let n = 0;
      n < 22 && (await next.isVisible()) && (await next.isEnabled());
      n += 1
    ) {
      await next.click();
    }
    await page.getByRole('button', { name: /^Chromosome 22,/ }).click();
    await expect(page.locator('#info')).toContainText('Chr 22');
    await fits(page);
    if (!mobile) {
      await button(page, 'Totals').click();
      await expect(page.locator('.chr-column')).toHaveCount(22);
      await expect(page.locator('#info')).toContainText('Chr 22');
      await page.locator('.chr-column').first().click();
      await expect(page.locator('#info')).toContainText('13.10 Mb');
      await fits(page);
      await button(page, 'Positions').click();
    }
    if (mobile || tablet) {
      await button(page, 'Compare').click();
    } else {
      await button(page, 'Compare results').click();
    }
    await expect(page.locator('.globalrow').first()).toBeVisible();
    await expect(page.locator('.comparison-tools optgroup')).toHaveCount(2);
    await expect(
      page.locator('.comparison-tools optgroup').first(),
    ).toHaveAttribute('label', 'Published means');
    await expect(
      page.locator('.comparison-tools optgroup').last(),
    ).toHaveAttribute('label', 'Direct comparison');
    await expect(page.locator('.comparison')).not.toContainText(
      /Study means|You -|Matched means/,
    );
    if (mobile || tablet) {
      await expect(page.locator('.inline-standing')).toHaveText(
        '4.14% - F-ROH ≥ 0.5 Mb 24 runs - 111.7 Mb',
      );
    }
    await fits(page);
    await page.locator('.reference-mode').selectOption('overOneHalfMb');
    await fits(page);
    if (!mobile && !tablet) {
      await expect(page.locator('.globalrow')).toHaveCount(22);
      await button(page, 'Close').click();
    }
    await openFile(page);
    await fits(page);
    await button(page, 'Analysis').click();
    await button(page, 'Expand').click();
    await expect(page.locator('.timeline li.done')).toHaveCount(7);
    await expect(
      page.getByRole('dialog', { name: 'DNA workspace' }),
    ).toBeVisible();
    await fits(page);
  });
}

test('minimum length updates all related views and PDF export', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  await expect(button(page, 'Download PDF')).toBeDisabled();
  const requests: string[] = [];
  page.on('request', (req) => {
    if (reportsOnly() || req.method() !== 'GET') {
      requests.push(req.url());
    }
  });
  await load(page);
  await expect(page.locator('#filter option')).toHaveText([
    '0.5 Mb',
    '1 Mb',
    '1.5 Mb',
    '2 Mb',
    '5 Mb',
    '10 Mb',
  ]);
  await page.locator('.threshold-row').nth(2).click();
  await expect(page.locator('#froh')).toHaveText('3.95%');
  await expect(page.locator('#totals dd').first()).toHaveText('20');
  await expect(page.locator('#filter option:checked')).toHaveText('1.5 Mb');
  await button(page, 'Compare').click();
  await expect(page.locator('.reference-mode')).toHaveValue('overOneHalfMb');
  await expect(page.locator('.inline-standing')).toHaveText(
    '3.95% - F-ROH ≥ 1.5 Mb Above all 21 cohort averages',
  );
  await button(page, 'Summary').click();
  await page.locator('.threshold-row').nth(4).click();
  await expect(page.locator('#froh')).toHaveText('3.14%');
  await expect(page.locator('#totals dd').first()).toHaveText('10');
  await expect(page.locator('#filter option:checked')).toHaveText('5 Mb');
  await expect(page.locator('#score p')).toContainText('runs ≥ 5 Mb');
  await button(page, 'Compare').click();
  await expect(page.locator('.reference-mode')).toHaveValue('overOneHalfMb');
  await expect(page.locator('.inline-standing')).toHaveText(
    '3.14% - F-ROH ≥ 5 Mb 10 of 24 runs - 84.8 Mb',
  );
  await button(page, 'ROH').click();
  await expect(page.locator('#groups button').nth(4)).toContainText('70%');
  await expect(page.locator('#histogram button b')).toHaveText([
    '0',
    '0',
    '0',
    '0',
    '7',
    '3',
  ]);
  await page.locator('#filter').selectOption({ label: '10 Mb' });
  await expect(page.locator('#pie path')).toHaveCount(1);
  await expect(page.locator('#groups button').last()).toContainText('100%');
  await page.locator('#histogram button').last().click();
  await expect(page.locator('dialog[open] tbody tr')).toHaveCount(3);
  await button(page, 'Close').click();
  await button(page, 'Map').click();
  await expect(page.locator('#info')).toContainText('1 run');
  await button(page, 'SNPs').click();
  await expect(page.locator('.genotype-values dd')).toHaveText([
    '69.00%',
    '31.00%',
  ]);
  const pdf = await capturePdf(button(page, 'Download PDF'), 10);
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  expect(pdf).toContain('/Author (FreeDNA)');
  const fonts: Record<string, { uni: Record<string, number> }> = JSON.parse(
    await readFile('frontend/src/features/journal/fonts.json', 'utf8'),
  );
  const encoded = (label: string): string =>
    `<${Array.from(label, (c) => fonts.b.uni[c].toString(16).padStart(2, '0')).join('')}> Tj`;
  expect(pdf).toContain(encoded('All autosomes'));
  expect(pdf).not.toContain(encoded('GLOBAL COMPARISON'));
  expect(pdf).not.toContain('private-report');
  expect(requests.filter((s) => !s.startsWith('blob:'))).toEqual([]);
});

test('rotate and resize with the ROH section selected', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  await load(page);
  await button(page, 'ROH').click();
  await page.locator('#pie path').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#groups button').nth(1)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('body')).toHaveClass(/land/);
  await expect(page.locator('#composition')).toBeVisible();
  await fits(page);
  await page.setViewportSize({ width: 800, height: 800 });
  await expect(page.locator('#score')).toBeVisible();
  await expect(page.locator('#hist')).toBeVisible();
  await expect(page.locator('#profile')).toBeVisible();
  await fits(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('#map')).toBeVisible();
  await fits(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#composition')).toBeVisible();
  await expect(page.locator('#profile')).toHaveCount(0);
  await fits(page);
});

test('a new report resets the filter, chart highlight and active section', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await go(page);
  await load(page);
  await page.locator('#filter').selectOption({ label: '10 Mb' });
  await button(page, 'ROH').click();
  await page.locator('#groups button').last().click();
  const next = testReport();
  next.config.min_length_bp = 1_000_000;
  await load(page, next);
  await expect(page.locator('#filter option:checked')).toHaveText('1 Mb');
  await expect(page.locator('.threshold-value').first()).toHaveText('N/M');
  await button(page, 'ROH').click();
  await expect(page.locator('#histogram .muted-group')).toHaveCount(0);
  await fits(page);
});

test('analysis details expand in place with no replay or redundant controls', async ({
  page,
}) => {
  await go(page);
  await expect(page).toHaveTitle('FreeDNA | Ancestry Analysis');
  await expect(page.locator('header')).not.toContainText('Activity');
  await selectReport(page);
  const dialog = page.getByRole('dialog', { name: 'DNA workspace' });
  await expect(dialog).toContainText(
    'DNA analysis stays in this browser and device',
  );
  await expect(dialog.getByRole('progressbar')).toHaveAttribute(
    'aria-valuenow',
    '100',
  );
  await expect(
    dialog.getByRole('button', { name: /Skip|Stop|×|Cancel/ }),
  ).toHaveCount(0);
  const before = (await bounds(dialog)).height;
  await button(page, 'Expand').click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator('.timeline li.done')).toHaveCount(7);
  expect((await bounds(dialog)).height).toBeGreaterThan(before);
  await button(page, 'Collapse').click();
  await expect(page.locator('.timeline')).toHaveCount(0);
  await button(page, 'View results').click();
  await expect(button(page, 'Download PDF')).toBeEnabled();
});

test('empty reports and invalid re-imports never leave stale results', async ({
  page,
}) => {
  await go(page);
  await load(page, {
    ...testReport(),
    segments: [],
    total_roh_bp: 0,
    f_roh: 0,
  });
  await expect(page.locator('#froh')).toHaveText('0.00%');
  await button(page, 'Composition').click();
  await expect(page.locator('#pie')).toContainText('No runs');
  await button(page, 'Close').click();
  await openFile(page);
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  await expect(page.locator('.console')).toContainText(
    'Not a valid DNA Kit analysis JSON report.',
  );
  await button(page, 'Close').click();
  await expect(page.locator('#froh')).toHaveText('—');
  await expect(button(page, 'Download PDF')).toBeDisabled();
});

test('unsupported archives rejected locally', async ({ page }) => {
  await go(page);
  const requests: string[] = [];
  page.on('request', (req) => {
    if (req.method() !== 'GET') {
      requests.push(req.url());
    }
  });
  await openFile(page);
  await page.locator('.upload input[type=file]').setInputFiles({
    name: 'fixture.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from('synthetic'),
  });
  await expect(page.locator('.console')).toContainText(
    reportsOnly()
      ? 'This viewer opens FreeDNA JSON reports'
      : 'Extract archives first',
  );
  expect(requests).toEqual([]);
});

test('comparison card follows the minimum and resets on a new upload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 650 });
  await go(page);
  const card = page.locator('.compare-summary');
  await expect(card).not.toContainText(/Below|Above|0.00%/);
  await load(page);
  await expect(card.locator('strong')).toHaveText('4.14%');
  await expect(card.locator('span')).toHaveText('F-ROH ≥ 0.5 Mb');
  await expect(card.locator('p')).toHaveText('24 runs - 111.7 Mb');
  await button(page, 'Compare results').click();
  const dialog = page.getByRole('dialog', { name: 'Compare results' });
  await expect(
    dialog.locator('.comparison-key,.personal-key,.inline-standing'),
  ).toHaveCount(0);
  await expect(dialog.locator('.your-row')).toHaveCount(1);
  await dialog.locator('.comparison-tools select').selectOption('lengthEurope');
  await expect(dialog.locator('.your-row strong')).toHaveText('106.7 Mb');
  await button(page, 'Close').click();
  await expect(card.locator('strong')).toHaveText('3.95%');
  await expect(card.locator('span')).toHaveText('F-ROH ≥ 1.5 Mb');
  await page.locator('#filter').selectOption({ label: '5 Mb' });
  await expect(card.locator('strong')).toHaveText('3.14%');
  await expect(card.locator('p')).toHaveText('10 of 24 runs - 84.8 Mb');
  await page.locator('#filter').selectOption({ label: '10 Mb' });
  await expect(card.locator('strong')).toHaveText('1.41%');
  await expect(card.locator('span')).toHaveText('F-ROH ≥ 10 Mb');
  await expect(card.locator('p')).toHaveText('3 of 24 runs - 38.2 Mb');
  await fits(page);
  await load(page, {
    ...testReport(),
    segments: [],
    total_roh_bp: 0,
    f_roh: 0,
  });
  await expect(card.locator('strong')).toHaveText('0.00%');
  await expect(card.locator('p')).toHaveText('No runs at this minimum');
  await page.locator('.threshold-source').last().click();
  await expect(page.locator('.threshold-share')).toHaveText('0.00%');
  await expect(page.locator('.definition')).toContainText('runs ≥ 10 Mb');
  await page.keyboard.press('Escape');
  await button(page, 'Compare results').click();
  await expect(dialog.locator('.your-row strong')).toHaveText('0.00%');
  await expect(dialog).not.toContainText(/Study means|You -/);
});

test('older reports and paginated comparisons preserve the publication thresholds', async ({
  page,
}) => {
  await go(page);
  const report = testReport();
  report.config = { ...report.config, min_length_bp: 1_000_000 };
  await load(page, report);
  await expect(page.locator('.threshold-value').first()).toHaveText('N/M');
  await expect(page.locator('.threshold-row').first()).toBeDisabled();
  await button(page, 'Sources - F-ROH ≥ 0.5 Mb').press('Enter');
  await expect(page.locator('.threshold-share')).toHaveText('N/M');
  await expect(page.locator('.definition')).toContainText(
    'Not measured at this threshold',
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('#filter option:checked')).toHaveText('1 Mb');
  await expect(page.locator('#filter option').first()).toHaveText('1 Mb');
  await button(page, 'Compare results').click();
  const selector = page.getByRole('combobox', {
    name: 'Reference dataset and ROH threshold',
  });
  await expect(selector).toHaveValue('overOneHalfMb');
  await expect(
    selector.locator('optgroup').first().locator('option'),
  ).toHaveCount(7);
  await selector.selectOption('europe');
  await expect(page.locator('.personal-marker')).toHaveCount(9);
  await selector.selectOption('overOneHalfMb');
  await expect(page.locator('.globalrow.your-row strong')).toHaveText(
    `${(measured(report, 1.5) * 100).toFixed(2)}%`,
  );
  await expect(page.locator('.globalrow')).toHaveCount(22);
  await button(page, 'Sources').click();
  await expect(
    page.getByRole('dialog', { name: 'Reference statistics' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await selector.selectOption('lengthEurope');
  await expect(page.locator('.globalrow')).toHaveCount(9);
  await expect(page.locator('.globalbars')).toContainText('35 Mb');
});

test.describe('local PLINK 2 startup', { tag: '@hosted' }, () => {
  const staticUrl = 'http://127.0.0.1:4174/atlas/';
  test('first upload only opens after isolation on a static subpath', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (crossOriginIsolated) {
        return;
      }
      const sw = navigator.serviceWorker;
      const register = sw.register.bind(sw);
      sw.register = async (
        ...args: Parameters<ServiceWorkerContainer['register']>
      ): Promise<ServiceWorkerRegistration> => {
        await new Promise<void>((resume) =>
          window.addEventListener('continue-setup', () => resume(), {
            once: true,
          }),
        );
        return register(...args);
      };
    });
    await page.goto(staticUrl);
    await expect(page.getByRole('status')).toHaveText(
      /Preparing local analysis/,
    );
    await expect(button(page, 'Upload DNA')).toHaveCount(0);
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    await page.evaluate(() =>
      window.dispatchEvent(new Event('continue-setup')),
    );
    await expect(button(page, 'Upload DNA')).toBeEnabled({ timeout: 15_000 });
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    const navigations: string[] = [];
    page.on('framenavigated', (frame) => navigations.push(frame.url()));
    await load(page);
    await button(page, 'Compare results').click();
    await expect(page.locator('.reference-mode')).toHaveValue('overOneHalfMb');
    await expect(page.locator('.your-row strong')).toHaveText('3.95%');
    expect(navigations).toEqual([]);
  });
  test('a first DNA file reaches the Rust importer without navigation', async ({
    page,
  }) => {
    await page.goto(staticUrl);
    await button(page, 'Upload DNA').click({ timeout: 15_000 });
    const navigations: string[] = [];
    page.on('framenavigated', (frame) => navigations.push(frame.url()));
    await page.locator('.upload input').setInputFiles({
      name: 'no-calls.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'rsid\tchromosome\tposition\tgenotype\nrs1\t1\t100001\t--\n',
      ),
    });
    await expect(page.getByRole('alert')).toContainText(
      'no usable autosomal diploid SNP calls',
    );
    await expect(page.locator('.file-info')).toHaveText('no-calls.txt');
    expect(navigations).toEqual([]);
  });
  test('unavailable isolation keeps reports usable without asking for DNA', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      navigator.serviceWorker.register = async (): Promise<never> => {
        throw new Error('Unavailable');
      };
    });
    await page.goto(staticUrl);
    await expect(button(page, 'Upload DNA')).toHaveCount(0);
    await expect(page.locator('#score p')).toContainText('JSON reports only');
    await button(page, 'Open report').click();
    await expect(page.locator('.upload')).toContainText(
      'Browser isolation is unavailable.',
    );
    await expect(page.locator('.upload input')).toHaveAttribute(
      'accept',
      '.json',
    );
    await page.locator('.upload input').setInputFiles({
      name: 'local.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(testReport())),
    });
    await button(page, 'View results').click();
    await expect(page.locator('#froh')).toHaveText('4.14%');
  });
});
for (const { positive, dev } of [
  { positive: true, dev: false },
  { positive: false, dev: false },
  { positive: true, dev: true },
]) {
  const host = dev ? 'a cold development server' : 'a static subpath';
  test(`local PLINK 2 ${positive ? 'positive' : 'negative'} fixture and privacy on ${host}`, {
    tag: '@engine',
  }, async ({ page, context }) => {
    test.setTimeout(240_000);
    const results: unknown = JSON.parse(
      await readFile('.cache/expected-reports.json', 'utf8'),
    );
    if (
      !results ||
      typeof results !== 'object' ||
      !('positive' in results) ||
      !('negative' in results)
    ) {
      throw new Error('Missing expected reports');
    }
    const expected = validate(positive ? results.positive : results.negative);
    const origin = dev ? 'http://127.0.0.1:4175' : 'http://127.0.0.1:4174';
    const violations: string[] = [];
    context.on('request', (req) => {
      const target = new URL(req.url()).origin;
      const method = req.method();
      const hasBody = req.postDataBuffer() !== null;
      const fixtureInUrl = /rs1_0|fixture\.txt/.test(req.url());
      if (target !== origin || method !== 'GET' || hasBody || fixtureInUrl) {
        violations.push(
          `${method} ${target} (${req.resourceType()}, hasBody=${hasBody}, fixtureInUrl=${fixtureInUrl})`,
        );
      }
    });
    await page.goto(origin + (dev ? '/' : '/atlas/'));
    await page.setViewportSize({ width: 1366, height: 768 });
    await button(page, 'Upload DNA').click({ timeout: 15_000 });
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    const navigations: string[] = [];
    page.on('framenavigated', (frame) => navigations.push(frame.url()));
    await page.locator('.upload input[type=file]').setInputFiles({
      name: 'fixture.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(fixture(positive)),
    });
    await page
      .getByRole('dialog', { name: 'DNA workspace' })
      .getByRole('button', { name: 'Close', exact: true })
      .click();
    await expect(page.locator('#froh')).toHaveText(
      `${(expected.f_roh * 100).toFixed(2)}%`,
      {
        timeout: 200_000,
      },
    );
    const { fmt, pct } = await import(
      '../../frontend/src/shared/format/numbers'
    );
    await expect(page.locator('.snps .number')).toHaveText(
      fmt(expected.homozygous_snps + expected.heterozygous_snps),
    );
    await expect(page.locator('.froh-summary dd').nth(0)).toHaveText(
      fmt(expected.segments.length),
    );
    await expect(page.locator('.froh-summary dd').nth(1)).toHaveText(
      `${prettyMb(expected.total_roh_bp / 1e6)} Mb`,
    );
    await expect(page.locator('.genotype-values dd').first()).toHaveText(
      pct(
        expected.homozygous_snps /
          (expected.homozygous_snps + expected.heterozygous_snps),
      ),
    );
    expect(navigations).toEqual([]);
  });
}

test('all six threshold summaries are readable before upload without changing the filter or fetching a paper', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 465 });
  await go(page);
  const requests: string[] = [];
  page.on('request', (req) => {
    if (new URL(req.url()).hostname === 'doi.org') {
      requests.push(req.url());
    }
  });
  await expect(page.locator('.threshold-row:disabled')).toHaveCount(6);
  for (const { mb, category, meaning, sources: refs } of thresholds) {
    const trigger = button(page, `Sources - F-ROH ≥ ${mb} Mb`);
    await trigger.click();
    await expect(page.locator('.threshold-guide strong')).toHaveText(
      `≥ ${mb} Mb`,
    );
    await expect(page.locator('.threshold-guide p').first()).toHaveText(
      meaning,
    );
    await expect(page.locator('.threshold-share')).toHaveCount(0);
    await expect(page.locator('.threshold-guide h3')).toHaveText(category);
    const note = page.locator('.threshold-guide .founder-note');
    if (mb === 0.5 || mb === 1) {
      await expect(note.locator('h4')).toHaveText(
        mb === 0.5 ? 'Founder effect' : 'Serial founder effects',
      );
      await expect(note.locator('a')).toHaveCount(0);
      const citation = page
        .locator('.threshold-guide .citations .citation')
        .last();
      await expect(citation).toHaveAttribute(
        'href',
        mb === 0.5
          ? 'https://www.genome.gov/genetics-glossary/Founder-Effect'
          : 'https://doi.org/10.1098/rspb.2008.0750',
      );
      await expect(citation).toHaveAttribute('rel', 'noopener noreferrer');
    } else {
      await expect(note).toHaveCount(0);
    }
    const links = page.locator('.threshold-guide .citations .citation');
    const context =
      mb === 0.5
        ? [sources.founder.author]
        : mb === 1
          ? [sources.serial.author]
          : [];
    await expect(links).toHaveText([
      ...refs.map((id) => sources[id].author),
      ...context,
    ]);
    for (const [i, ref] of refs.entries()) {
      await expect(links.nth(i)).toHaveAttribute(
        'href',
        `https://doi.org/${sources[ref].doi}`,
      );
      await expect(links.nth(i)).toHaveAttribute('rel', 'noopener noreferrer');
    }
    await fits(page);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await expect(page.locator('#filter')).toBeDisabled();
  expect(requests).toEqual([]);
  await page.locator('.select-file').click();
  await expect(page.locator('.upload input')).toHaveAttribute(
    'accept',
    reportsOnly() ? '.json' : '.txt,.csv,.tsv,.vcf,.json',
  );
});

test('six ranges yield six wedges when populated, and each cutoff has its own citations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await go(page);
  const report = testReport();
  const minimums = [0.5, 1, 1.5, 2, 5, 10];
  report.segments = minimums.map((mb, i) => ({
    chromosome: i + 1,
    start: 1,
    end: mb * 1e6,
  }));
  report.total_roh_bp = report.segments.reduce((sum, s) => sum + s.end, 0);
  report.f_roh = report.total_roh_bp / report.denominator_bp;
  await load(page, report);
  const shares = await page.locator('.threshold-value').allTextContents();
  await button(page, 'About minimum length').click();
  for (const [i, mb] of minimums.entries()) {
    if (i > 0) {
      await button(page, 'Next').click();
    }
    await expect(page.locator('.threshold-guide strong')).toHaveText(
      `≥ ${mb} Mb`,
    );
    await expect(
      page.locator('.citations a[href^="https://doi.org/"]'),
    ).toHaveCount(mb === 1 ? 3 : 2);
    await expect(page.locator('.threshold-share')).toHaveText(shares[i]);
    await expect(page.locator('#filter option:checked')).toHaveText('0.5 Mb');
    await fits(page);
  }
  await button(page, 'Close').click();
  await button(page, 'ROH').click();
  await expect(page.locator('#pie path')).toHaveCount(6);
  await expect(page.locator('#groups b')).toHaveText(new Array(6).fill('1'));
  await page.locator('#pie path').last().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#groups button').last()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.bin:not(.muted-group)')).toHaveAttribute(
    'data-group',
    '5',
  );
  await fits(page);
});

test('a small screen can page through all 21 study means plus a separate personal bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await go(page);
  await load(page);
  await button(page, 'Compare').click();
  await page.locator('.comparison-tools select').selectOption('overOneHalfMb');
  const names: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    await fits(page);
    names.push(
      ...(await page.locator('.globalrow > span').allInnerTexts()).map((name) =>
        name.trim(),
      ),
    );
    const next = button(page, 'Next');
    if (!(await next.isEnabled())) {
      break;
    }
    await next.click();
  }
  expect(names).toHaveLength(22);
  expect(names.sort()).toEqual(
    ['Your genome', ...publishedCohorts.map((row) => row.label)].sort(),
  );
});
