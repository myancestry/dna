import { rmSync } from 'node:fs';

for (const path of [
  'coverage',
  'dist',
  'reports-dist',
  'frontend/public/engines',
  '.cache',
  'target',
  'test-results',
  'playwright-report',
]) {
  rmSync(path, { recursive: true, force: true });
}
