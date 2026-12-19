import { spawnSync } from 'node:child_process';

export function run(
  tool: string,
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): void {
  const { error, status } = spawnSync(tool, args, {
    stdio: 'inherit',
    env,
  });

  if (error) {
    throw error;
  }

  if (status !== 0) {
    process.exit(status ?? 1);
  }
}

export function npm(task: string): void {
  const cli = process.env.npm_execpath;

  if (!cli) {
    throw new Error('Run this task with npm from the project root.');
  }

  run(process.execPath, [cli, 'run', task]);
}
