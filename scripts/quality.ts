import { npm, run } from './lib/run.ts';
import { formatTools, prepare } from './rust.ts';

const write = process.argv.includes('--write');
const styles = 'frontend/src/**/*.scss';

const prettier: string[] = [
  styles,
  'frontend/src/**/*.svelte',
  'frontend/*.html',
  '.github/workflows/*.{yml,yaml}',
];

run(
  'cargo',
  ['fmt', '--all', ...(write ? [] : ['--check'])],
  prepare(formatTools),
);

if (write) {
  run('biome', [
    'lint',
    '--write',
    '--unsafe',
    '--only=style/useBlockStatements',
    '.',
  ]);
}

run('prettier', [write ? '--write' : '--check', ...prettier]);

run('biome', [
  'check',
  ...(write ? ['--write'] : []),
  '--error-on-warnings',
  '.',
]);

run('stylelint', [styles, ...(write ? ['--fix'] : []), '--max-warnings', '0']);

npm('check');

run('cargo', [
  'clippy',
  '--locked',
  '--workspace',
  '--all-targets',
  '--',
  '-D',
  'warnings',
]);
