import { writeFileSync } from 'node:fs';
import { test as base, type Worker } from '@playwright/test';
import { collectWorkers, type Scope } from './workers';

async function captureServiceWorker(worker: Worker) {
  try {
    return await worker.evaluate(() => (globalThis as Scope).__coverage__);
  } catch (error) {
    if (!(error instanceof Error && /worker (?:was|has been) closed/i.test(error.message))) {
      throw error;
    }
  }
}

export const test = base.extend({
  page: async ({ page, context }, use, info) => {
    const enabled = info.project.name === 'coverage';
    let workers = 0;
    if (enabled) {
      await page.addInitScript(collectWorkers);
      page.on('worker', () => workers++);
    }
    await use(page);
    if (!enabled || info.status === 'skipped') {
      return;
    }
    if (workers) {
      await page.waitForFunction(n => (globalThis as Scope).workerMaps?.length === n, workers, {
        timeout: 5000
      });
    }
    const maps = await page.evaluate(() => {
      const { __coverage__, workerMaps } = globalThis as Scope;
      return [__coverage__, ...(workerMaps ?? [])];
    });
    if (!maps[0] || maps.slice(1).some(map => !map)) {
      throw Error(`Missing coverage on ${page.url()}`);
    }
    maps.push(...(await Promise.all(context.serviceWorkers().map(captureServiceWorker))));
    const name = info.tags.find(t => t.startsWith('@locale-'))?.slice(1) ?? info.testId;
    writeFileSync(`.cache/coverage/frontend/runs/${name}.json`, JSON.stringify(maps.filter(Boolean)));
  }
});
