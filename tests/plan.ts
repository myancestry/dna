import type manifest from '../package.json';

type Task = keyof typeof manifest.scripts;

export function suites(engine: boolean): Task[] {
  const tasks: Task[] = ['test:tools', 'test:backend', 'test:ui'];

  if (engine) {
    tasks.push('check:engine', 'stage:plink', 'build:frontend', 'test:release');
  }

  return tasks;
}

export function browserInstall(
  name: 'chromium' | 'firefox' | 'webkit',
  executable?: string,
  skip?: string,
): string[] {
  if (executable || /^(?:1|true|yes)$/i.test(skip ?? '')) {
    return [];
  }

  return [
    'install',
    '--no-remove',
    ...(name === 'chromium' ? ['--only-shell'] : []),
    name,
  ];
}
