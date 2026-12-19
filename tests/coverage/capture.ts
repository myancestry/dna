import { writeFileSync } from 'node:fs';
import {
  type BrowserContext,
  test as base,
  type Page,
  type TestInfo,
  type Worker,
} from '@playwright/test';
import { collectWorkers, type Scope } from './workers';

async function captureServiceWorker(
  worker: Worker,
): Promise<Scope['__coverage__'] | undefined> {
  try {
    return await worker.evaluate(() => (globalThis as Scope).__coverage__);
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        /worker (?:was|has been) closed/i.test(error.message)
      )
    ) {
      throw error;
    }

    return undefined;
  }
}

export const test = base.extend({
  page: async (
    { page, context }: { page: Page; context: BrowserContext },
    use: (page: Page) => Promise<void>,
    info: TestInfo,
  ): Promise<void> => {
    const enabled = info.project.name === 'coverage';
    let workers = 0;

    if (enabled) {
      await page.addInitScript(collectWorkers);

      page.on('worker', () => {
        workers += 1;
      });
    }

    await use(page);

    if (!enabled || info.status === 'skipped') {
      return;
    }

    if (workers > 0) {
      await page.waitForFunction(
        (count) => (globalThis as Scope).workerMaps?.length === count,
        workers,
        { timeout: 5_000 },
      );
    }

    const maps = await page.evaluate(() => {
      const { __coverage__, workerMaps } = globalThis as Scope;

      return [__coverage__, ...(workerMaps ?? [])];
    });

    if (!maps[0] || maps.slice(1).some((map) => !map)) {
      throw new Error(`Missing coverage on ${page.url()}`);
    }

    maps.push(
      ...(await Promise.all(
        context.serviceWorkers().map(captureServiceWorker),
      )),
    );

    const name =
      info.tags.find((tag) => tag.startsWith('@locale-'))?.slice(1) ??
      info.testId;

    writeFileSync(
      `.cache/coverage/frontend/runs/${name}.json`,
      JSON.stringify(maps.filter(Boolean)),
    );
  },
});
