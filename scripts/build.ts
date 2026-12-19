import { execFileSync, spawn } from 'node:child_process';
import { watch, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { codecName } from '../contracts/codec.ts';
import { wasmArtifact, wasmBindgen, wasmManifest, wasmTarget } from './rust.ts';
import { stage, stagePlink } from './stage-plink.ts';

const vite = resolve('node_modules/vite/bin/vite.js');

const run = (command: string, args: string[]): void => {
  execFileSync(command, args, { stdio: 'inherit' });
};

function rust(profile: 'debug' | 'release'): void {
  const bindgen = wasmBindgen();

  const output = execFileSync(
    'cargo',
    [
      'build',
      '--locked',
      '--manifest-path',
      wasmManifest,
      '--lib',
      '--target',
      wasmTarget,
      '--message-format=json-render-diagnostics',
      ...(profile === 'release' ? ['--release'] : []),
    ],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      maxBuffer: 16 * 1024 * 1024,
    },
  );

  const wasm = wasmArtifact(output);

  stage('rust', (directory) => {
    run(bindgen, [
      '--target',
      'web',
      '--out-dir',
      directory,
      '--out-name',
      codecName,
      wasm,
    ]);

    writeFileSync(resolve(directory, '.build-stamp'), String(Date.now()));
  });
}

function development(): void {
  stagePlink();
  rust('debug');

  const server = spawn(process.execPath, [vite, ...process.argv.slice(3)], {
    stdio: 'inherit',
  });

  let timer: NodeJS.Timeout | undefined;

  const rebuild = (): void => {
    clearTimeout(timer);

    timer = setTimeout(() => {
      try {
        rust('debug');
      } catch (error) {
        console.error(error);
      }
    }, 300);
  };

  const sources = [
    'backend',
    'Cargo.toml',
    'Cargo.lock',
    'rust-toolchain.toml',
  ];

  const watchers = sources.map((path) =>
    watch(path, { recursive: path === 'backend' }, rebuild),
  );

  const close = (): void => {
    clearTimeout(timer);

    for (const watcher of watchers) {
      watcher.close();
    }

    if (!server.killed) {
      server.kill();
    }
  };

  process.once('SIGINT', close);
  process.once('SIGTERM', close);

  server.once('exit', (code) => {
    close();
    process.exitCode = code ?? 0;
  });

  server.once('error', (error) => {
    close();
    throw error;
  });
}

switch (process.argv[2]) {
  case 'dev':
    development();
    break;
  case 'production':
    stagePlink();
    rust('release');
    run(process.execPath, [vite, 'build']);
    break;
  case 'rust':
    rust('release');
    break;
  default:
    throw new Error('Unknown build mode');
}
