import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, type FullConfig, firefox, webkit } from '@playwright/test';
import { browserInstall } from './plan.ts';

export default async function setup({ projects }: FullConfig): Promise<void> {
  const { browserName = 'chromium', launchOptions } = projects[0].use;

  const args = browserInstall(
    browserName,
    launchOptions?.executablePath,
    process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD,
  );

  if (args.length > 0) {
    const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));

    execFileSync(process.execPath, [cli, ...args], { stdio: 'inherit' });
  }

  const browser = await { chromium, firefox, webkit }[browserName].launch(
    launchOptions,
  );

  await browser.close();
}
