import { defineConfig, type PlaywrightTestProject } from '@playwright/test';

const browserName =
  process.env.PLAYWRIGHT_BROWSER === 'firefox' ? 'firefox' : 'chromium';

const executablePath: string | undefined =
  browserName === 'chromium'
    ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    : undefined;

const baseURL = 'http://127.0.0.1:4173';
const mode: string = process.env.MYDNA_SUITE ?? 'coverage';

const viewer: PlaywrightTestProject = {
  name: 'viewer',
  testIgnore: '**/coverage.spec.ts',
  grepInvert: /@(?:hosted|engine)\b/,
};

const coverage: PlaywrightTestProject = {
  name: 'coverage',
  grepInvert: /@engine\b/,
};

const release: PlaywrightTestProject = {
  name: 'release',
  testIgnore: '**/coverage.spec.ts',
};

const suites = new Map([
  ['coverage', [coverage]],
  ['viewer', [viewer]],
  ['both', [coverage, viewer]],
  ['release', [release]],
]);

const projects = suites.get(mode);

if (!projects) {
  throw new Error(`Unknown browser suite ${mode}`);
}

const production = projects.includes(release);
const preview = production ? '' : ' --outDir ../.cache/coverage/app';

const server = (
  command: string,
  url: string,
): {
  command: string;
  url: string;
  reuseExistingServer: boolean;
} => ({
  command,
  url,
  reuseExistingServer: production && !process.env.CI,
});

const webServer =
  mode === 'viewer'
    ? []
    : [
        server(
          `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort${preview}`,
          baseURL,
        ),
        server(
          `node scripts/serve-static.ts${production ? '' : ' .cache/coverage/app'}`,
          'http://127.0.0.1:4174/atlas/',
        ),
      ];

if (production) {
  webServer.push({
    command:
      'npm run dev:ui -- --host 127.0.0.1 --port 4175 --strictPort --force',
    url: 'http://127.0.0.1:4175/',
    reuseExistingServer: false,
  });
}

export default defineConfig({
  globalSetup: './tests/browser-setup.ts',
  testDir: './tests/frontend',
  testMatch: '**/*.spec.ts',
  workers: production ? 1 : 3,
  fullyParallel: !production,
  projects,
  webServer,
  use: {
    browserName,
    baseURL,
    acceptDownloads: false,
    launchOptions: executablePath ? { executablePath } : {},
  },
});
