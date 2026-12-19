import assert from 'node:assert/strict';
import type { Locator, Page } from '@playwright/test';

declare global {
  interface Window {
    mockPdfs: { filename: string; blob: Blob | undefined }[];
  }
}

export async function mockPdfDownloads(
  page: Page,
): Promise<() => Promise<void>> {
  const nativeDownloads: string[] = [];

  page.on('download', (file) => {
    nativeDownloads.push(file.suggestedFilename());
  });

  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    const files = new Map<string, Blob>();
    let id = 0;

    window.mockPdfs = [];

    URL.createObjectURL = (file: Blob | MediaSource): string => {
      if (!(file instanceof Blob && file.type === 'application/pdf')) {
        return create(file);
      }

      id += 1;

      const url = `blob:mock-pdf/${id}`;

      files.set(url, file);

      return url;
    };

    URL.revokeObjectURL = (url: string): void => {
      if (!files.delete(url)) {
        revoke(url);
      }
    };

    document.addEventListener(
      'click',
      (event) => {
        const link =
          event.target instanceof Element
            ? event.target.closest<HTMLAnchorElement>('a[download]')
            : null;

        if (!link) {
          return;
        }

        event.preventDefault();

        window.mockPdfs.push({
          filename: link.download,
          blob: files.get(link.href),
        });
      },
      true,
    );
  });

  return async (): Promise<void> => {
    assert.deepEqual(nativeDownloads, [], 'Unexpected native browser download');

    const unclaimed = await page.evaluate(
      () => window.mockPdfs?.map((file) => file.filename) ?? [],
    );

    assert.deepEqual(unclaimed, [], 'Unexpected mock download');
  };
}

export async function capturePdf(
  button: Locator,
  minimumMb: number,
): Promise<string> {
  await button.click();

  const { filename, bytes } = await button.page().evaluate(async () => {
    if (window.mockPdfs.length !== 1) {
      throw new Error(`Expected one PDF, received ${window.mockPdfs.length}`);
    }

    const [{ filename, blob }] = window.mockPdfs.splice(0);

    if (!blob) {
      throw new Error(`Missing PDF blob for ${filename}`);
    }

    return {
      filename,
      bytes: new Uint8Array(await blob.arrayBuffer()),
    };
  });

  assert.equal(filename, `FreeDNA-${minimumMb}Mb.pdf`);

  const pdf = Buffer.from(bytes).toString('latin1');

  assert.ok(
    pdf.startsWith('%PDF-') && pdf.trimEnd().endsWith('%%EOF'),
    'Incomplete PDF',
  );

  return pdf;
}
