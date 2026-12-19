import { expect } from '@playwright/test';
import catalog from '../../frontend/src/domain/experiments.json' with {
  type: 'json',
};
import { fixture } from '../fixtures/genotypes';
import { capturePdf } from '../fixtures/pdf';
import { testReport } from '../fixtures/report';
import { button, fits, go, load, openFile, test } from './ui';

test('standalone entry mounts and accepts only local JSON', async ({
  page,
}) => {
  await page.goto('/viewer.html');
  await button(page, 'Open report').first().click();
  await expect(page.locator('.upload input')).toHaveAttribute(
    'accept',
    '.json',
  );
  await page.locator('.upload input').setInputFiles({
    name: 'loaded.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(testReport())),
  });
  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText('4.14%');
});

test('the worker passes synthetic PLINK output to the Rust adapter without navigation', async ({
  page,
}) => {
  await go(page);
  await openFile(page);

  const requests: string[] = [];
  page.on('request', (r) => {
    if (
      r.method() !== 'GET' ||
      r.isNavigationRequest() ||
      new URL(r.url()).origin !== new URL(page.url()).origin
    ) {
      requests.push(r.url());
    }
  });
  await page.locator('.upload input').setInputFiles({
    name: 'synthetic.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(fixture(true)),
  });
  await expect(button(page, 'View results')).toBeVisible();
  await expect(page.locator('.froh-summary dd').first()).toHaveText('1');
  await expect(page.locator('.froh-summary dd').nth(1)).toHaveText('3.58 Mb');
  expect(requests).toEqual([]);
});

test('worker failure clears old results and enables a new selection', async ({
  page,
}) => {
  await go(page);
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'small.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('rsid chromosome position genotype\nrs1 1 11 GG\n'),
  });
  await expect(page.getByRole('alert')).toContainText(
    'Expected synthetic fixture',
  );
  await expect(page.locator('#export')).toBeDisabled();
  await button(page, 'Upload').click();
  await expect(button(page, 'Browse files')).toBeEnabled();
});

test('a shared language URL overrides storage and updates paths in place under a project prefix', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('FreeDNA-language', 'en'),
  );
  await page.goto('http://127.0.0.1:4174/atlas/de/?view=map#result');
  await expect(page.locator('h1')).toHaveText('Gemeinsame Abstammung', {
    timeout: 15_000,
  });
  await expect(button(page, 'DNA laden')).toBeEnabled();
  expect(await page.evaluate(() => document.baseURI)).toBe(
    'http://127.0.0.1:4174/atlas/',
  );
  await button(page, 'Sprache').click();
  await button(page, 'English (UK)').click();
  await expect(page).toHaveURL(
    'http://127.0.0.1:4174/atlas/en-GB/?view=map#result',
  );
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'synthetic.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(fixture(true)),
  });
  await expect(button(page, 'View results')).toBeVisible();
  await expect(page.locator('.froh-summary dd').first()).toHaveText('1');
});

test('only the requested language is fetched and changes in browser preferences apply in automatic mode', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/\/de-[^/]+\.js$/.test(request.url())) {
      requests.push(request.url());
    }
  });
  await go(page);
  await expect(button(page, 'Language')).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'languages', { value: ['de-DE'] });
    window.dispatchEvent(new Event('languagechange'));
  });
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  expect(requests).toHaveLength(1);
  await expect(page).toHaveTitle('FreeDNA | Abstammungsanalyse');
  await button(page, 'Sprache').click();
  await button(page, 'English (UK)').click();
  await page.evaluate(() => window.dispatchEvent(new Event('languagechange')));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await button(page, 'Language').click();
  await button(page, 'Deutsch').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  expect(requests).toHaveLength(1);
});

test('a language download failure keeps the current report open', async ({
  page,
}) => {
  await page.route('**/de-*.js', (route) => route.abort());
  await go(page);
  await load(page);
  await button(page, 'Language').click();
  await button(page, 'Deutsch').click();
  await expect(page.getByRole('alert')).toContainText('Language unavailable');
  await expect(page).toHaveTitle('FreeDNA | Ancestry Analysis');
  await expect(page.locator('.brand-section')).toHaveText('Ancestry Analysis');
  await expect(page.locator('#froh')).toHaveText('4.14%');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
});

test('isolation can request a single reload and fails safely with restricted storage or a rejected registration', async ({
  page,
}) => {
  await go(page);

  const states = await page.evaluate(async () => {
    const { needsIsolationReload }: typeof import('../coverage/browser') =
      await import(new URL('language-suite.js', document.baseURI).href);

    const workers = Object.assign(new EventTarget(), {
      controller: { scriptURL: '' },
      async register(url: URL): Promise<void> {
        this.controller.scriptURL = url.href;
      },
    });
    Object.defineProperty(navigator, 'serviceWorker', {
      value: workers,
      configurable: true,
    });

    const once = await needsIsolationReload();
    const again = await needsIsolationReload();
    sessionStorage.clear();
    workers.register = async (): Promise<void> => {
      throw new Error('registration denied');
    };

    const denied = await needsIsolationReload();
    Object.defineProperty(window, 'sessionStorage', {
      get(): never {
        throw new DOMException('denied', 'SecurityError');
      },
    });

    const blocked = await needsIsolationReload();
    return { once, again, denied, blocked };
  });
  expect(states).toEqual({
    once: true,
    again: false,
    denied: false,
    blocked: false,
  });
  await load(page);
});

for (const [name, error] of [
  ['bad-exit', 'exit 7'],
  ['missing-file', 'PLINK ROH output missing'],
]) {
  test(`worker rejects ${name} without publishing a report`, async ({
    page,
  }) => {
    await page.addInitScript((name) => {
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, { ...options, name });
        }
      };
    }, name);
    await go(page);
    await openFile(page);
    await page.locator('.upload input').setInputFiles({
      name: 'synthetic.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(fixture(true)),
    });
    await expect(page.getByRole('alert')).toContainText(error);
    await expect(page.locator('#export')).toBeDisabled();
    await expect(page.locator('.view-results')).toHaveCount(0);
  });
}

test('one local report powers the kit, six inclusive lengths and the PDF', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 860 });
  await go(page);

  const requests: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'GET' || r.url().endsWith('.panel')) {
      requests.push(r.url());
    }
  });
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'test.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(fixture(true)),
  });
  await button(page, 'View results').click();

  const expected = 3_580_001 / 22_960_002;

  const precise = `${(expected * 100).toFixed(3)}%`;
  await expect(page.locator('#filter')).toHaveValue('500000');
  await expect(page.locator('#froh')).toHaveText(
    `${(expected * 100).toFixed(2)}%`,
  );
  await expect(page.locator('.compare-summary')).toContainText(
    'All 1,043 HGDP samples average 5.98% at ≥0.5 Mb.',
  );
  await button(page, 'QC').click();
  await expect(page.locator('.dialog-notes').last()).toContainText('100 SNPs');
  await page.keyboard.press('Escape');
  await page.locator('#filter').selectOption('1500000');
  await button(page, 'Compare results').click();

  const ref = page.locator('.reference-mode');
  await expect(ref).toHaveValue('hgdp650k-original');
  await expect(page.getByLabel('Comparison threshold')).toHaveValue('≥ 1.5 Mb');
  await expect(page.locator('.your-row strong')).toHaveText(precise);
  await expect(page.locator('.direct-bars .globalrow')).toHaveCount(9);
  await expect(page.locator('.contrast-note')).toContainText(
    'Closest to your score',
  );
  await expect(page.locator('.contrast-note')).not.toContainText('Furthest');
  await expect(page.locator('.contrast-note')).not.toContainText(' pp');
  await expect(page.locator('.featured-gap')).toContainText('average for');
  await button(page, 'Method').click();
  await expect(page.locator('.dialog-notes .citation')).toHaveCount(2);
  await expect(page.locator('.dialog-notes .citation').first()).toContainText(
    'Kirin et al.',
  );
  while (await button(page, 'Next').isVisible()) {
    await button(page, 'Next').click();
  }
  await expect(page.locator('dialog[open] .dialog-notes')).toContainText(
    'closest regional average',
  );
  await page.keyboard.press('Escape');
  await button(page, 'Table').click();
  await expect(page.locator('.regional-kit td')).toHaveText([
    precise,
    precise,
    precise,
    precise,
    '0.000%',
    '0.000%',
  ]);
  await page.locator('.regional-means thead button').last().click();
  await expect(page.locator('.your-row strong')).toHaveText('0.000%');
  await page.getByLabel('Compare groups').selectOption('population');
  await expect(page.locator('.pooled-row')).toHaveCount(1);
  await expect(page.locator('#filter')).toHaveValue('10000000');
  await ref.selectOption('lengthEurope');
  await expect(page.locator('.your-row')).toContainText('3.58 Mb');
  await ref.selectOption('europe');
  await expect(page.locator('.your-row')).toHaveCount(1);
  await ref.selectOption('hgdp650k-original');
  await expect(page.getByLabel('Comparison threshold')).toHaveValue('≥ 1.5 Mb');
  await page.keyboard.press('Escape');
  await capturePdf(page.locator('#export'), 1.5);
  await page.setViewportSize({ width: 375, height: 740 });
  await button(page, 'Compare').click();
  await expect(page.locator('.mobile-gap strong')).toHaveText(precise);
  await expect(page.locator('.compact-tools select')).toHaveCount(2);
  await expect(page.locator('.experiment-tools .text-button')).toHaveText(
    'Method',
  );
  await expect(page.locator('.mobile-gap')).toContainText('average');
  await expect(page.getByLabel('Comparison threshold')).toHaveCount(0);
  await page.locator('#filter').selectOption('10000000');
  await expect(page.locator('.mobile-gap strong')).toHaveText('0.000%');
  await expect(page.locator('.mobile-summary .pool-stat')).toHaveText(
    'All 1,043 HGDP samples average 1.128% at ≥10 Mb.',
  );
  await expect(page.locator('#filter')).toHaveValue('10000000');
  expect(requests).toEqual([]);
});

test('a genuine empty call still has a personal chart and six regional comparison summaries', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, { ...options, name: 'no-runs' });
      }
    };
  });
  await page.setViewportSize({ width: 1366, height: 850 });
  await go(page);
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'no-runs.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(fixture(true)),
  });
  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText('0.00%');
  await expect(page.locator('#score p')).toContainText('No runs detected');
  await button(page, 'QC').click();
  await expect(page.locator('.dialog-notes').last()).toContainText(
    'No qualifying runs',
  );
  await page.keyboard.press('Escape');
  for (const min of [0.5, 1, 1.5, 2, 5, 10]) {
    await page.locator('#filter').selectOption(String(min * 1e6));

    const expected = catalog[0].rows
      .filter((r) => r.scope === 'region' && r.bp === min * 1e6 && !r.strict)
      .sort((a, b) => a.value - b.value || a.label.localeCompare(b.label))[0];
    await expect(page.locator('.featured-gap')).toContainText(expected.label);
    await expect(page.locator('.featured-gap')).toContainText(
      `${(expected.value * 100).toFixed(2)}%`,
    );
    await button(page, 'Compare results').click();
    await expect(page.getByLabel('Comparison threshold')).toHaveValue(
      `≥ ${min} Mb`,
    );
    await expect(page.locator('.your-row strong')).toHaveText('0.000%');
    await page.getByLabel('Compare groups').selectOption('origin');
    await expect(page.locator('.your-row')).toHaveCount(1);
    await button(page, 'Table').click();
    await expect(page.locator('.regional-kit td')).toHaveText(
      new Array(6).fill('0.000%'),
    );
    await page.keyboard.press('Escape');
  }
});

test('an imported JSON cannot supply a different direct comparison score', async ({
  page,
}) => {
  await go(page);

  const forged = {
    ...testReport(),
    direct: {
      id: 'hgdp650k-original',
      reference_sha256: '0'.repeat(64),
      scores: [
        {
          cutoff_bp: 500_000,
          strict: false as const,
          total_bp: 1,
          fraction: 1,
        },
      ],
    },
  };
  await load(page, forged);
  await expect(page.locator('#froh')).toHaveText('4.14%');
  await button(page, 'Compare results').click();
  await page.locator('.reference-mode').selectOption('hgdp650k-original');
  await expect(page.locator('.your-row')).toHaveCount(0);
  await expect(page.locator('.experiment-note')).toContainText(
    'Open the raw kit',
  );
});

test('a flagged value stays visible and a missing score is different from zero', async ({
  page,
}) => {
  await go(page);
  await page.evaluate(async () => {
    const { renderPartialComparison }: typeof import('../coverage/browser') =
      await import(new URL('language-suite.js', document.baseURI).href);

    const root = document.createElement('section');
    root.id = 'partial-comparison';
    root.style.cssText =
      'position:fixed;inset:0;z-index:9999;overflow:auto;background:white';
    document.body.appendChild(root);
    renderPartialComparison(root);
  });

  const group = page.locator('#partial-comparison');
  await expect(group.locator('.your-row strong')).toHaveText('0.000%*');
  await expect(group.locator('.estimate-key')).toContainText('Estimate');
  await expect(group.locator('input')).toHaveCount(0);
  await group.getByRole('button', { name: 'Table', exact: true }).click();
  await expect(group.locator('.regional-kit td').first()).toHaveText('0.000%*');
  await expect(group.locator('.regional-kit td').last()).toHaveText('—');
  await expect(group.locator('.low-density').first()).toContainText('1.200%*');
  await expect(group.locator('.regional-key')).toContainText('Unavailable');
});

test('translated comparisons keep one live selector in the compact layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await go(page);
  await button(page, 'Compare').click();

  const filter = page.locator('#filter');

  const reference = page.locator('.reference-mode');
  await reference.selectOption('hgdp650k-original');
  await expect(page.getByLabel('Comparison threshold')).toHaveCount(0);
  await expect(filter).toBeEnabled();
  await filter.selectOption('2000000');
  await expect(page.locator('.direct-bars')).toHaveAttribute(
    'aria-label',
    /≥ 2 Mb/,
  );
  await button(page, 'Method').click();
  await expect(page.locator('dialog[open] .citation')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'test.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(fixture(true)),
  });
  await button(page, 'View results').click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.language-trigger').click();
  await button(page, 'Deutsch').click();
  await expect(page.locator('.featured-gap')).toContainText(
    'Amerika - Unter dem Durchschnitt (17,21',
  );
  await filter.selectOption('10000000');
  await expect(page.locator('.featured-gap')).toContainText(
    'Unter dem Durchschnitt',
  );
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.locator('#views button').last().click();
  await filter.selectOption('1500000');
  await expect(page.locator('.mobile-gap strong')).toHaveText(/^15,592\s*%$/);
  await expect(page.locator('.mobile-summary .pool-stat')).toContainText(
    'HGDP',
  );
  await expect(page.locator('.comparison-tools select')).toHaveCount(2);
  await page.locator('.experiment-tools .text-button').click();
  await expect(page.locator('dialog[open] .dialog-notes')).toContainText(
    'HGDP',
  );
  await page.keyboard.press('Escape');
  await reference.selectOption('europe');
  await expect(
    page.locator('.comparison-tools + .inline-standing'),
  ).toBeVisible();
  await reference.selectOption('hgdp650k-original');
  for (const code of [
    'ur',
    'pcm',
    'arz',
    'mr',
    'te',
    'sw',
    'ha',
    'pnb',
    'fil',
  ]) {
    await page.setViewportSize({ width: 375, height: 775 });
    await page.locator('.language-trigger').click();
    await page.locator('#languages input').fill(code);
    await page.locator(`#languages button[lang="${code}"]`).click();
    await expect(page.locator('html')).toHaveAttribute('lang', code);
    await expect(page.locator('.mobile-summary strong')).toHaveCount(1);
    await expect(page.locator('.direct-bars .your-row')).toHaveCount(1);
    await expect(page.locator('.direct-bars .pooled-row')).toHaveCount(1);
    await expect(page.locator('.experiment-tools select')).toHaveCount(0);
    await expect(filter).toHaveValue('1500000');
    await fits(page);
    await page.locator('.compact-tools select').last().selectOption('origin');
    await page.locator('.experiment-tools .segmented button').last().click();
    await expect(page.locator('.regional-kit td')).toHaveCount(6);
    await expect(page.locator('.pooled-mean td')).toHaveCount(6);
    await page.locator('.regional-means thead button').nth(2).click();
    await page.locator('.compact-tools select').last().selectOption('region');
  }
});
