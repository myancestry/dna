import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  expect,
  type Locator,
  type Page,
  type Response,
} from '@playwright/test';
import { test as base } from '../coverage/capture';
import { mockPdfDownloads } from '../fixtures/pdf';
import { testReport } from '../fixtures/report';

export const test = base.extend({
  page: async (
    { page }: { page: Page },
    use: (page: Page) => Promise<void>,
  ): Promise<void> => {
    const assertDownloadsHandled = await mockPdfDownloads(page);

    await use(page);
    await assertDownloadsHandled();
  },
});

export const reportsOnly = (): boolean => test.info().project.name === 'viewer';

export const button = (page: Page, name: string): Locator =>
  page.getByRole('button', { name, exact: true });

export const go = (page: Page): Promise<Response | null> =>
  page.goto(
    reportsOnly()
      ? pathToFileURL(resolve('reports-dist/FreeDNA-Viewer.html')).href
      : '/',
  );

export const openFile = (page: Page): Promise<void> =>
  button(page, reportsOnly() ? 'Open report' : 'Upload DNA').click();

export async function selectReport(
  page: Page,
  report = testReport(),
): Promise<void> {
  await openFile(page);

  await expect(
    page.getByRole('dialog', { name: 'DNA workspace' }),
  ).toBeVisible();

  await page.locator('.upload input[type=file]').setInputFiles({
    name: 'private-report.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(report)),
  });
}

export async function load(page: Page, report = testReport()): Promise<void> {
  await selectReport(page, report);
  await button(page, 'View results').click();

  await expect(page.locator('#froh')).toHaveText(
    `${(report.f_roh * 100).toFixed(2)}%`,
  );
}

export async function fits(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const issues: string[] = [];

          if (
            document.documentElement.scrollWidth > innerWidth ||
            document.documentElement.scrollHeight > innerHeight ||
            scrollY !== 0 ||
            scrollX !== 0
          ) {
            issues.push('scroll');
          }

          const nodes = document.querySelectorAll<HTMLElement>(
            [
              'header',
              '.tools button',
              '.brand',
              '.brand-section',
              '#filter',
              '#views button',
              '.grid>section',
              '.grid>section :is(button,dt,dd,h2,p,.number,#froh,#run-stats,#pie,.hint,#info,#range,.globalrow,.reference-mode)',
              'dialog[open]',
              'dialog[open] :is(.threshold-guide p,.threshold-share,.citation,.globalrow,.timeline,.citations,.upload,.drop,.compatibility,.compatibility dt,.compatibility dd,.privacy,.status-panel,.dialog-head,button)',
            ].join(','),
          );

          for (const element of nodes) {
            if (
              element.getClientRects().length === 0 ||
              element.closest('dialog:not([open])')
            ) {
              continue;
            }

            const rect = element.getBoundingClientRect();
            const container = element.parentElement
              ?.closest('dialog[open], .grid>section')
              ?.getBoundingClientRect();

            if (
              rect.x < -1 ||
              rect.y < -1 ||
              rect.right > innerWidth + 1 ||
              rect.bottom > innerHeight + 1 ||
              (container &&
                (rect.left < container.left - 1 ||
                  rect.top < container.top - 1 ||
                  rect.right > container.right + 1 ||
                  rect.bottom > container.bottom + 1))
            ) {
              issues.push(
                element.id ||
                  element.className ||
                  element.textContent?.slice(0, 25) ||
                  element.tagName,
              );
            }
          }

          for (const [left, right] of [
            ['#score p', '#totals'],
            ['.brand', '#filter'],
            ['.tools', '#filter'],
            ['.brand', '.tools'],
            ['.brand-section', '.tools'],
            ['.brand-section', '#filter'],
            ['#info', '#pager'],
            ['#value', '#totals'],
          ]) {
            const leftRect = document
              .querySelector(left)
              ?.getBoundingClientRect();

            const rightRect = document
              .querySelector(right)
              ?.getBoundingClientRect();

            if (
              leftRect &&
              rightRect &&
              leftRect.width > 0 &&
              rightRect.width > 0 &&
              Math.min(leftRect.right, rightRect.right) -
                Math.max(leftRect.left, rightRect.left) >
                1 &&
              Math.min(leftRect.bottom, rightRect.bottom) -
                Math.max(leftRect.top, rightRect.top) >
                1
            ) {
              issues.push(`${left} overlaps ${right}`);
            }
          }

          return issues;
        }),
      { timeout: 1_500 },
    )
    .toEqual([]);
}
