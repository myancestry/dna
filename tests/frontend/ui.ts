import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { test } from '../coverage/capture';
import { testReport } from '../fixtures/report';

export { test };
export const reportsOnly = () => test.info().project.name === 'viewer';
export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
export const go = (p: Page) =>
  p.goto(reportsOnly() ? pathToFileURL(resolve('reports-dist/MyDNA-Viewer.html')).href : '/');
export const openFile = (p: Page) => button(p, reportsOnly() ? 'Open report' : 'Upload DNA').click();
export async function selectReport(page: Page, report = testReport()) {
  await openFile(page);
  await expect(page.getByRole('dialog', { name: 'DNA workspace' })).toBeVisible();
  await page.locator('.upload input[type=file]').setInputFiles({
    name: 'private-report.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(report))
  });
}
export async function load(page: Page, report = testReport()) {
  await selectReport(page, report);
  await button(page, 'View results').click();
  await expect(page.locator('#froh')).toHaveText(`${(report.f_roh * 100).toFixed(2)}%`);
}
export async function fits(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const issues: string[] = [];
          if (
            document.documentElement.scrollWidth > innerWidth ||
            document.documentElement.scrollHeight > innerHeight ||
            scrollY ||
            scrollX
          ) {
            issues.push('scroll');
          }
          const nodes = document.querySelectorAll<HTMLElement>(
            'header, .tools button, .brand, .brand-section, #filter, #views button, .grid>section, .grid>section :is(button,dt,dd,h2,p,.number,#froh,#run-stats,#pie,.hint,#info,#range,.globalrow,.reference-mode),dialog[open],dialog[open] :is(.threshold-guide p,.threshold-share,.citation,.globalrow,.timeline,.citations,.upload,.drop,.compatibility,.compatibility dt,.compatibility dd,.privacy,.status-panel,.dialog-head,button)'
          );
          for (const el of nodes) {
            if (!el.getClientRects().length || el.closest('dialog:not([open])')) {
              continue;
            }
            const r = el.getBoundingClientRect();
            const c = el.parentElement?.closest('dialog[open], .grid>section')?.getBoundingClientRect();
            if (
              r.x < -1 ||
              r.y < -1 ||
              r.right > innerWidth + 1 ||
              r.bottom > innerHeight + 1 ||
              (c &&
                (r.left < c.left - 1 ||
                  r.top < c.top - 1 ||
                  r.right > c.right + 1 ||
                  r.bottom > c.bottom + 1))
            ) {
              issues.push(el.id || el.className || el.textContent?.slice(0, 25) || el.tagName);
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
            ['#value', '#totals']
          ]) {
            const a = document.querySelector(left)?.getBoundingClientRect();
            const b = document.querySelector(right)?.getBoundingClientRect();
            if (
              a?.width &&
              b?.width &&
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            ) {
              issues.push(`${left} overlaps ${right}`);
            }
          }
          return issues;
        }),
      { timeout: 1500 }
    )
    .toEqual([]);
}
