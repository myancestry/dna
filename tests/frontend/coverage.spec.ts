import { expect } from '@playwright/test';
import { fixture } from '../fixtures/genotypes';
import { testReport } from '../fixtures/report';
import { button, go, load, openFile, test } from './ui';

test('standalone entry mounts and accepts only local JSON', async ({ page }) => {
  await page.goto('/viewer.html');
  await button(page, 'Open report').first().click();
  await expect(page.locator('.upload input')).toHaveAttribute('accept', '.json');
  await page.locator('.upload input').setInputFiles({
    name: 'loaded.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(testReport()))
  });
  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText('4.14%');
});

test('the worker passes synthetic PLINK output to the Rust adapter without navigation', async ({ page }) => {
  await go(page);
  await openFile(page);
  const requests: string[] = [];
  page.on('request', r => {
    if (
      r.method() !== 'GET' ||
      r.isNavigationRequest() ||
      new URL(r.url()).origin !== new URL(page.url()).origin
    ) {
      requests.push(r.url());
    }
  });
  await page
    .locator('.upload input')
    .setInputFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(fixture(true)) });
  await expect(button(page, 'View results')).toBeVisible();
  await expect(page.locator('.froh-summary dd').first()).toHaveText('1');
  await expect(page.locator('.froh-summary dd').nth(1)).toHaveText('3.58 Mb');
  expect(requests).toEqual([]);
});

test('worker failure clears old results and enables a new selection', async ({ page }) => {
  await go(page);
  await openFile(page);
  await page.locator('.upload input').setInputFiles({
    name: 'small.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('rsid chromosome position genotype\nrs1 1 11 GG\n')
  });
  await expect(page.getByRole('alert')).toContainText('Expected synthetic fixture');
  await expect(page.locator('#export')).toBeDisabled();
  await button(page, 'Upload').click();
  await expect(button(page, 'Browse files')).toBeEnabled();
});

test('a shared language URL overrides storage and updates paths in place under a project prefix', async ({
  page
}) => {
  await page.addInitScript(() => localStorage.setItem('mydna-language', 'en'));
  await page.goto('http://127.0.0.1:4174/atlas/de/?view=map#result');
  await expect(page.locator('h1')).toHaveText('Homozygotieabschnitte', { timeout: 15000 });
  await expect(button(page, 'DNA laden')).toBeEnabled();
  expect(await page.evaluate(() => document.baseURI)).toBe('http://127.0.0.1:4174/atlas/');
  await button(page, 'Sprache').click();
  await button(page, 'English').click();
  await expect(page).toHaveURL('http://127.0.0.1:4174/atlas/en/?view=map#result');
  await openFile(page);
  await page
    .locator('.upload input')
    .setInputFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(fixture(true)) });
  await expect(button(page, 'View results')).toBeVisible();
  await expect(page.locator('.froh-summary dd').first()).toHaveText('1');
});
test('only the requested language is fetched and changes in browser preferences apply in automatic mode', async ({
  page
}) => {
  const requests: string[] = [];
  page.on('request', request => {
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
  await expect(page).toHaveTitle('MyDNA | Gemeinsame Abstammung');
  await button(page, 'Sprache').click();
  await button(page, 'English').click();
  await page.evaluate(() => window.dispatchEvent(new Event('languagechange')));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await button(page, 'Language').click();
  await button(page, 'Deutsch').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  expect(requests).toHaveLength(1);
});
test('a language download failure keeps the current report open', async ({ page }) => {
  await page.route('**/de-*.js', route => route.abort());
  await go(page);
  await load(page);
  await button(page, 'Language').click();
  await button(page, 'Deutsch').click();
  await expect(page.getByRole('alert')).toContainText('Language unavailable');
  await expect(page).toHaveTitle('MyDNA | Shared Ancestry');
  await expect(page.locator('.brand-section')).toHaveText('Shared Ancestry');
  await expect(page.locator('#froh')).toHaveText('4.14%');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('isolation can request a single reload and fails safely with restricted storage or a rejected registration', async ({
  page
}) => {
  await go(page);
  const states = await page.evaluate(async () => {
    const { needsIsolationReload }: typeof import('../coverage/browser') = await import(
      new URL('language-suite.js', document.baseURI).href
    );
    const workers = Object.assign(new EventTarget(), {
      controller: { scriptURL: '' },
      async register(url: URL) {
        this.controller.scriptURL = url.href;
      }
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: workers, configurable: true });
    const once = await needsIsolationReload();
    const again = await needsIsolationReload();
    sessionStorage.clear();
    workers.register = async () => {
      throw Error('registration denied');
    };
    const denied = await needsIsolationReload();
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      }
    });
    const blocked = await needsIsolationReload();
    return { once, again, denied, blocked };
  });
  expect(states).toEqual({ once: true, again: false, denied: false, blocked: false });
  await load(page);
});

for (const [name, error] of [
  ['bad-exit', 'exit 7'],
  ['missing-file', 'PLINK ROH output missing']
]) {
  test(`worker rejects ${name} without publishing a report`, async ({ page }) => {
    await page.addInitScript(name => {
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, { ...options, name });
        }
      };
    }, name);
    await go(page);
    await openFile(page);
    await page
      .locator('.upload input')
      .setInputFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(fixture(true)) });
    await expect(page.getByRole('alert')).toContainText(error);
    await expect(page.locator('#export')).toBeDisabled();
    await expect(page.locator('.view-results')).toHaveCount(0);
  });
}
