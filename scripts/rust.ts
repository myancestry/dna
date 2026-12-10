import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const wasmTarget = 'wasm32-unknown-unknown';
export const wasmManifest = resolve('backend/wasm/Cargo.toml');

export function wasmArtifact(output: string): string {
  for (const line of output.split('\n')) {
    if (!line.startsWith('{')) {
      continue;
    }
    const event: { reason: string; manifest_path?: string; filenames?: string[] } = JSON.parse(line);
    if (event.reason === 'compiler-artifact' && event.manifest_path === wasmManifest) {
      const file = event.filenames?.find(path => path.endsWith('.wasm'));
      if (file) {
        return file;
      }
    }
  }
  throw Error(`Cargo produced no .wasm file for ${wasmManifest}`);
}

function execute(file: string, args: string[], env: NodeJS.ProcessEnv): string | undefined {
  if (file === 'rustup' || args[0] === 'install') {
    console.log(`Preparing Rust tools with ${file} ${args.join(' ')}`);
  }
  const { status, stdout } = spawnSync(file, args, {
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', file === 'rustup' || file === 'cargo' ? 'inherit' : 'ignore']
  });
  return status === 0 ? stdout.trim() : undefined;
}

function commands(settings: NodeJS.ProcessEnv, command: typeof execute, env = settings) {
  const run = (file: string, args: string[]) => command(file, args, env);
  function install(file: 'cargo' | 'rustup', args: string[]) {
    const setup = `${file} ${args.join(' ')}`;
    if (settings.RUSTUP_AUTO_INSTALL === '0') {
      throw Error(`Automatic Rust setup is disabled. Run ${setup}`);
    }
    if (run(file, args) === undefined) {
      throw Error(`Rust tool setup failed. Check ${file} and network access, then run ${setup}`);
    }
  }
  return { run, install };
}

interface CargoMetadata {
  packages: { id: string; name: string; version: string }[];
  resolve: { root: string; nodes: { id: string; dependencies: string[] }[] };
}

export function wasmBindgen(settings: NodeJS.ProcessEnv = process.env, command = execute) {
  const { run, install } = commands(settings, command);
  const output = run('cargo', [
    'metadata',
    '--locked',
    '--format-version',
    '1',
    '--manifest-path',
    wasmManifest,
    '--filter-platform',
    wasmTarget
  ]);
  if (!output) {
    throw Error(`Cannot resolve locked dependencies for ${wasmManifest}`);
  }
  const { packages, resolve: graph }: CargoMetadata = JSON.parse(output);
  const direct = graph.nodes.find(node => node.id === graph.root)?.dependencies;
  const matches = packages.filter(pkg => pkg.name === 'wasm-bindgen' && direct?.includes(pkg.id));
  if (matches.length !== 1) {
    throw Error(`Expected one direct wasm-bindgen dependency in ${wasmManifest}`);
  }
  const { version } = matches[0];
  const root = join('.cache', 'wasm-bindgen', version);
  const local = resolve(root, 'bin', process.platform === 'win32' ? 'wasm-bindgen.exe' : 'wasm-bindgen');
  const compatible = (file: string) => run(file, ['--version']) === `wasm-bindgen ${version}`;
  const existing = ['wasm-bindgen', local].find(compatible);
  if (existing) {
    return existing;
  }
  install('cargo', [
    'install',
    '--locked',
    '--root',
    root,
    '--version',
    `=${version}`,
    '--bin',
    'wasm-bindgen',
    'wasm-bindgen-cli'
  ]);
  if (!compatible(local)) {
    throw Error(`Expected wasm-bindgen ${version} at ${local} after installation`);
  }
  return local;
}

function tools(
  component: 'rustfmt' | 'llvm-tools-preview',
  settings: NodeJS.ProcessEnv,
  command: typeof execute
) {
  const toolchain = settings.MYDNA_NIGHTLY?.trim() || settings.MYDNA_COVERAGE_TOOLCHAIN?.trim() || 'nightly';
  const env: NodeJS.ProcessEnv = { ...settings, RUSTUP_TOOLCHAIN: toolchain, RUSTUP_AUTO_INSTALL: '0' };
  const { run, install } = commands(settings, command, env);
  const compiler = () => run('rustc', ['--print', 'sysroot', '--print', 'host-tuple']);
  let info = compiler();
  if (!info) {
    install('rustup', [
      'toolchain',
      'install',
      toolchain,
      '--profile',
      'minimal',
      '--component',
      component,
      '--no-self-update'
    ]);
    info = compiler();
  }
  const [root, host] = info?.split(/\r?\n/) ?? [];
  if (!root || !host) {
    throw Error(`Cannot locate the Rust compiler and host for ${toolchain}`);
  }
  const dir = component === 'rustfmt' ? join(root, 'bin') : join(root, 'lib', 'rustlib', host, 'bin');
  const binary = (name: string) => join(dir, process.platform === 'win32' ? `${name}.exe` : name);
  const files = (component === 'rustfmt' ? ['rustfmt', 'cargo-fmt'] : ['llvm-profdata', 'llvm-cov']).map(
    binary
  );
  const missing = () => files.filter(file => run(file, ['--version']) === undefined);
  if (missing().length) {
    install('rustup', ['component', 'add', component, '--toolchain', toolchain]);
    const failed = missing();
    if (failed.length) {
      throw Error(`Repair ${component} for ${toolchain}. Cannot run ${failed.join(', ')}`);
    }
  }
  return { env, host, files };
}

export function coverageTools(settings: NodeJS.ProcessEnv = process.env, command = execute) {
  const {
    env,
    host,
    files: [profdata, cov]
  } = tools('llvm-tools-preview', settings, command);
  return { env, host, profdata, cov };
}

export function formatTools(settings: NodeJS.ProcessEnv = process.env, command = execute) {
  return tools('rustfmt', settings, command).env;
}

export function prepare<T>(setup: () => T): T {
  try {
    return setup();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
