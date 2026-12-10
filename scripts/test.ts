import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import manifest from '../package.json' with { type: 'json' };
import { writeBadges } from '../tests/coverage/badges.ts';
import type { Coverage, Layer, Metric } from '../tests/coverage/gate.ts';
import { suites } from '../tests/plan.ts';
import { npm } from './lib/run.ts';

const engine =
  existsSync('node_modules/plink-wasm') ||
  Object.hasOwn(manifest.dependencies, 'plink-wasm') ||
  !!(process.env.PLINK_NATIVE || process.env.PLINK_PATCHED_NATIVE);
const summary = 'coverage/summary.json';
rmSync(summary, { force: true });
for (const task of suites(engine)) {
  npm(task);
}

const read = <T>(path: string): T => JSON.parse(readFileSync(`coverage/${path}.json`, 'utf8'));
function results(layer: Layer): Coverage {
  const lines = read<Metric>(`${layer}/lines`);
  const branches = read<Metric>(`${layer}/branches`);
  console.log(
    `${layer}   lines ${lines.percent.toFixed(2)}%   branches ${branches.percent.toFixed(2)}%   coverage/${layer}/index.html`
  );
  return { lines, branches };
}
const frontend = results('frontend');
const backend = results('backend');
const languages = read<Record<string, Coverage>>('frontend/locales');
const release = engine ? 'passed' : 'skipped';
writeFileSync(summary, `${JSON.stringify({ frontend, backend, languages, release }, null, 2)}\n`);
writeBadges({ frontend, backend });
console.log(`${Object.keys(languages).length} languages passed. Combined results in ${summary}`);
if (!engine) {
  console.log('PLINK release tests skipped. Install the project’s plink-wasm package to include them.');
}
