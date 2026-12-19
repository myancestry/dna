import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { coverageTools, prepare } from '../../scripts/rust.ts';
import { requireCoverage } from './gate.ts';

const run = (file: string, args: string[]): string =>
  execFileSync(file, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 32 * 1024 * 1024,
  });

const { env, host, profdata, cov } = prepare(coverageTools);

const dir = resolve('coverage/backend');
const raw = resolve('.cache/coverage/rust');

for (const path of [dir, raw]) {
  rmSync(path, { force: true, recursive: true });
  mkdirSync(path, { recursive: true });
}

const result = spawnSync(
  'cargo',
  [
    'test',
    '--workspace',
    '--locked',
    '--tests',
    '--target',
    host,
    '--message-format=json',
  ],
  {
    env: {
      ...env,
      LLVM_PROFILE_FILE: join(raw, '%p-%m.profraw'),
      RUSTFLAGS: [
        env.RUSTFLAGS,
        '-Cinstrument-coverage -Zcoverage-options=branch',
      ]
        .join(' ')
        .trim(),
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 32 * 1024 * 1024,
  },
);

if (result.error) {
  throw result.error;
}

const objects: string[] = [];

for (const line of result.stdout.split('\n')) {
  if (!line.startsWith('{')) {
    if (line) {
      console.log(line);
    }

    continue;
  }

  const event: {
    reason: string;
    executable?: string;
    profile?: { test: boolean };
    message?: { rendered?: string };
  } = JSON.parse(line);

  if (event.message?.rendered) {
    console.error(event.message.rendered);
  }

  if (
    event.reason === 'compiler-artifact' &&
    event.executable &&
    event.profile?.test
  ) {
    objects.push('-object', event.executable);
  }
}

if (result.status !== 0 || objects.length === 0) {
  throw new Error('Rust tests did not complete successfully');
}

const profile = join(raw, 'tests.profdata');

run(profdata, ['merge', '-sparse', raw, '-o', profile]);

const args: string[] = [
  `-instr-profile=${profile}`,
  ...objects,
  '-sources',
  resolve('backend/core/src'),
  resolve('backend/wasm/src'),
];

const summary = run(cov, ['export', '-summary-only', ...args]);

type LLVMCounts = {
  covered: number;
  count: number;
};

const data: {
  data: {
    totals: {
      lines: LLVMCounts;
      branches: LLVMCounts;
    };
  }[];
} = JSON.parse(summary);

writeFileSync(join(dir, 'summary.json'), summary);

writeFileSync(
  join(dir, 'lcov.info'),
  run(cov, ['export', '-format=lcov', ...args]),
);

run(cov, ['show', '-format=html', `-output-dir=${dir}`, ...args]);

console.log(run(cov, ['report', ...args]));

const { lines, branches }: { lines: LLVMCounts; branches: LLVMCounts } =
  data.data[0].totals;

const counts = ({
  covered,
  count,
}: LLVMCounts): { covered: number; total: number } => ({
  covered,
  total: count,
});

requireCoverage('backend', counts(lines), counts(branches));
