import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const wasmTarget = 'wasm32-unknown-unknown';
export const wasmManifest: string = resolve('backend/wasm/Cargo.toml');

interface Commands {
  run(file: string, args: string[]): string | undefined;
  install(file: 'cargo' | 'rustup', args: string[]): void;
}

interface CargoMetadata {
  packages: {
    id: string;
    name: string;
    version: string;
  }[];
  resolve: {
    root: string;
    nodes: {
      id: string;
      dependencies: string[];
    }[];
  };
}

interface RustTools {
  env: NodeJS.ProcessEnv;
  host: string;
  files: string[];
}

interface CoverageTools {
  env: NodeJS.ProcessEnv;
  host: string;
  profdata: string;
  cov: string;
}

export function wasmArtifact(output: string): string {
  for (const line of output.split('\n')) {
    if (!line.startsWith('{')) {
      continue;
    }

    const event: {
      reason: string;
      manifest_path?: string;
      filenames?: string[];
    } = JSON.parse(line);

    if (
      event.reason === 'compiler-artifact' &&
      event.manifest_path === wasmManifest
    ) {
      const file: string | undefined = event.filenames?.find((path) =>
        path.endsWith('.wasm'),
      );

      if (file) {
        return file;
      }
    }
  }

  throw new Error(`Cargo produced no .wasm file for ${wasmManifest}`);
}

function execute(
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): string | undefined {
  if (file === 'rustup' || args[0] === 'install') {
    console.log(`Preparing Rust tools with ${file} ${args.join(' ')}`);
  }

  const { status, stdout } = spawnSync(file, args, {
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1_024 * 1_024,
    stdio: [
      'ignore',
      'pipe',
      file === 'rustup' || file === 'cargo' ? 'inherit' : 'ignore',
    ],
  });

  return status === 0 ? stdout.trim() : undefined;
}

function commands(
  settings: NodeJS.ProcessEnv,
  command: typeof execute,
  env: NodeJS.ProcessEnv = settings,
): Commands {
  const run = (file: string, args: string[]): ReturnType<typeof execute> =>
    command(file, args, env);

  function install(file: 'cargo' | 'rustup', args: string[]): void {
    const setup = `${file} ${args.join(' ')}`;

    if (settings.RUSTUP_AUTO_INSTALL === '0') {
      throw new Error(`Automatic Rust setup is disabled. Run ${setup}`);
    }

    if (run(file, args) === undefined) {
      throw new Error(
        `Rust tool setup failed. Check ${file} and network access, then run ${setup}`,
      );
    }
  }

  return { run, install };
}

export function wasmBindgen(
  settings: NodeJS.ProcessEnv = process.env,
  command: typeof execute = execute,
): string {
  const { run, install } = commands(settings, command);

  const output: string | undefined = run('cargo', [
    'metadata',
    '--locked',
    '--format-version',
    '1',
    '--manifest-path',
    wasmManifest,
    '--filter-platform',
    wasmTarget,
  ]);

  if (!output) {
    throw new Error(`Cannot resolve locked dependencies for ${wasmManifest}`);
  }

  const { packages, resolve: graph }: CargoMetadata = JSON.parse(output);

  const direct: string[] | undefined = graph.nodes.find(
    (node) => node.id === graph.root,
  )?.dependencies;

  const matches: CargoMetadata['packages'] = packages.filter(
    (pkg) => pkg.name === 'wasm-bindgen' && direct?.includes(pkg.id),
  );

  if (matches.length !== 1) {
    throw new Error(
      `Expected one direct wasm-bindgen dependency in ${wasmManifest}`,
    );
  }

  const { version } = matches[0];

  const root: string = join('.cache', 'wasm-bindgen', version);

  const local: string = resolve(
    root,
    'bin',
    process.platform === 'win32' ? 'wasm-bindgen.exe' : 'wasm-bindgen',
  );

  const compatible = (file: string): boolean =>
    run(file, ['--version']) === `wasm-bindgen ${version}`;

  const existing: string | undefined = ['wasm-bindgen', local].find(compatible);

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
    'wasm-bindgen-cli',
  ]);

  if (!compatible(local)) {
    throw new Error(
      `Expected wasm-bindgen ${version} at ${local} after installation`,
    );
  }

  return local;
}

function tools(
  component: 'rustfmt' | 'llvm-tools-preview',
  settings: NodeJS.ProcessEnv,
  command: typeof execute,
): RustTools {
  const toolchain: string =
    settings.FreeDNA_NIGHTLY?.trim() ||
    settings.FreeDNA_COVERAGE_TOOLCHAIN?.trim() ||
    'nightly';

  const env: NodeJS.ProcessEnv = {
    ...settings,
    RUSTUP_TOOLCHAIN: toolchain,
    RUSTUP_AUTO_INSTALL: '0',
  };

  const { run, install } = commands(settings, command, env);

  const compiler = (): string | undefined =>
    run('rustc', ['--print', 'sysroot', '--print', 'host-tuple']);

  let info: string | undefined = compiler();

  if (!info) {
    install('rustup', [
      'toolchain',
      'install',
      toolchain,
      '--profile',
      'minimal',
      '--component',
      component,
      '--no-self-update',
    ]);

    info = compiler();
  }

  const [root, host] = info?.split(/\r?\n/) ?? [];

  if (!root || !host) {
    throw new Error(
      `Cannot locate the Rust compiler and host for ${toolchain}`,
    );
  }

  const dir: string =
    component === 'rustfmt'
      ? join(root, 'bin')
      : join(root, 'lib', 'rustlib', host, 'bin');

  const binary = (name: string): string =>
    join(dir, process.platform === 'win32' ? `${name}.exe` : name);

  const files: string[] = (
    component === 'rustfmt'
      ? ['rustfmt', 'cargo-fmt']
      : ['llvm-profdata', 'llvm-cov']
  ).map(binary);

  const missing = (): string[] =>
    files.filter((file) => run(file, ['--version']) === undefined);

  if (missing().length > 0) {
    install('rustup', [
      'component',
      'add',
      component,
      '--toolchain',
      toolchain,
    ]);

    const failed: string[] = missing();

    if (failed.length > 0) {
      throw new Error(
        `Repair ${component} for ${toolchain}. Cannot run ${failed.join(', ')}`,
      );
    }
  }

  return { env, host, files };
}

export function coverageTools(
  settings: NodeJS.ProcessEnv = process.env,
  command: typeof execute = execute,
): CoverageTools {
  const {
    env,
    host,
    files: [profdata, cov],
  } = tools('llvm-tools-preview', settings, command);

  return { env, host, profdata, cov };
}

export function formatTools(
  settings: NodeJS.ProcessEnv = process.env,
  command: typeof execute = execute,
): NodeJS.ProcessEnv {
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
