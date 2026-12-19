import { writeFileSync } from 'node:fs';
import { after } from 'node:test';
import type { CoverageMapData } from 'istanbul-lib-coverage';

import.meta.glob('../frontend/**/*.test.ts', { eager: true });

after(() => {
  const { __coverage__: data } = globalThis as typeof globalThis & {
    __coverage__?: CoverageMapData;
  };

  if (!data) {
    throw new Error('Missing unit coverage');
  }

  writeFileSync(
    '.cache/coverage/frontend/runs/unit.json',
    JSON.stringify([data]),
  );
});
