import { spawnSync } from 'node:child_process';

export function run(tool: string, args: string[], env = process.env) {
  const { error, status } = spawnSync(tool, args, { stdio: 'inherit', env });
  if (error) {
    throw error;
  }
  if (status !== 0) {
    process.exit(status ?? 1);
  }
}

export function npm(task: string) {
  const cli = process.env.npm_execpath;
  if (!cli) {
    throw Error('Run this task with npm from the project root.');
  }
  run(process.execPath, [cli, 'run', task]);
}
