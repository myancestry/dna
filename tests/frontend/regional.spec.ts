import { expect } from '@playwright/test';
import catalog from '../../frontend/src/domain/experiments.json' with {
  type: 'json',
};
import { button, go, test } from './ui';

const lengths = [0.5, 1, 1.5, 2, 5, 10];

const regions = catalog[0].rows.filter(
  (row) => row.scope === 'region' && !row.strict,
);

const labels: string[] = [...new Set(regions.map((row) => row.label))];

type ExpectedRow = {
  group: string;
  count: string;
  values: string[];
  counts: string[];
};

function expectedRow(label?: string): ExpectedRow {
  const columns = lengths.map((mb) => {
    const rows = regions.filter(
      (row) => row.bp === mb * 1e6 && (!label || row.label === label),
    );

    const n = rows.reduce((sum, row) => sum + row.n, 0);
    const value = rows.reduce((sum, row) => sum + row.value * row.n, 0) / n;

    return {
      count: n.toLocaleString('en-US'),
      value: `${(100 * value).toFixed(3)}%`,
    };
  });

  return {
    group: label ?? 'All samples',
    count: columns[0].count,
    values: columns.map((column) => column.value),
    counts: columns.map((column) => `${column.count} samples`),
  };
}

const pooled = expectedRow();

test('the direct comparison shows six inclusive means and participant-weighted totals', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 850 });
  await go(page);
  await button(page, 'Compare results').click();

  const menu = page.locator('.reference-mode');

  await expect(menu.locator('optgroup').last().locator('option')).toHaveCount(
    1,
  );

  await menu.selectOption('hgdp650k-original');

  await expect(button(page, 'Bar chart')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await expect(
    page.getByLabel('Comparison threshold').locator('option'),
  ).toHaveText(lengths.map((mb) => `≥ ${mb} Mb`));

  await expect(page.locator('.pooled-row')).toContainText('All samples');

  await expect(page.getByLabel('Compare groups').locator('option')).toHaveText([
    'Regions',
    'Populations',
    'Geographic origins',
  ]);

  await button(page, 'Table').click();

  await expect(page.locator('.regional-means thead button')).toHaveText(
    lengths.map((mb) => `≥ ${mb} Mb`),
  );

  const expected = [...labels.map((label) => expectedRow(label)), pooled];

  expect(expected).toHaveLength(8);

  const table = page.locator('.regional-means');

  const cells = await table.locator('tbody tr').evaluateAll((nodes) =>
    nodes.map((row) => ({
      group: row.querySelector('th span')?.textContent?.trim(),
      count: row.querySelector('th small')?.textContent?.trim(),
      values: Array.from(row.querySelectorAll('td'), (cell) =>
        cell.textContent?.trim(),
      ),
      counts: Array.from(row.querySelectorAll('td'), (cell) => cell.title),
    })),
  );

  expect(cells).toEqual(
    expected.sort(
      (a, b) => Number.parseFloat(b.values[0]) - Number.parseFloat(a.values[0]),
    ),
  );

  await expect(table.locator('.pooled-mean th')).toContainText('All samples');
  await expect(table.locator('.regional-kit')).toHaveCount(0);
  await expect(page.locator('.comparison input')).toHaveCount(0);
  await expect(page.getByLabel('Regional estimates')).toHaveCount(0);
  await expect(table.locator('.pooled-mean small')).toHaveText('1,043');

  await table.locator('thead button').first().click();

  await expect(page.getByLabel('Comparison threshold')).toHaveValue('≥ 0.5 Mb');
  await expect(page.locator('.pooled-row')).toContainText(pooled.values[0]);

  await button(page, 'Table').click();
  await table.locator('thead button').nth(1).click();

  await expect(page.locator('.pooled-row')).toContainText(pooled.values[1]);

  await menu.selectOption('europe');

  await expect(page.locator('.regional-means')).toHaveCount(0);
  await expect(page.locator('.reference-note')).toBeVisible();
});

test('small screens can reach the last column and pooled row together', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 730 });
  await go(page);

  await button(page, 'Compare').click();
  await page.locator('.reference-mode').selectOption('hgdp650k-original');
  await button(page, 'Table').click();

  await expect(page.locator('.scroll-lengths')).toBeVisible();

  const last = page.locator('.pooled-mean td').last();

  await last.scrollIntoViewIfNeeded();

  await expect(last).toBeInViewport();
  await expect(page.locator('.pooled-mean th')).toBeInViewport();

  await expect(
    page.locator('.regional-means thead button').last(),
  ).toBeInViewport();

  await expect(last).toContainText(pooled.values[5]);

  expect(
    await page
      .locator('.comparison')
      .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true);
});
