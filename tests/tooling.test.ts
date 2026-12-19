import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import {
  coverageTools,
  formatTools,
  wasmArtifact,
  wasmBindgen,
  wasmManifest,
} from '../scripts/rust.ts';
import { browserInstall, suites } from './plan.ts';

test('the root command covers both layers and the viewer, adding release tests only with the engine', () => {
  const base = suites(false);

  assert.deepEqual(base, ['test:tools', 'test:backend', 'test:ui']);
  assert.deepEqual(suites(true), [
    ...base,
    'check:engine',
    'stage:plink',
    'build:frontend',
    'test:release',
  ]);
});

test('browser setup requests the selected Playwright binary and keeps other cached versions', () => {
  assert.deepEqual(browserInstall('chromium'), [
    'install',
    '--no-remove',
    '--only-shell',
    'chromium',
  ]);

  assert.deepEqual(browserInstall('firefox'), [
    'install',
    '--no-remove',
    'firefox',
  ]);

  assert.deepEqual(
    browserInstall('chromium', '', 'false'),
    browserInstall('chromium'),
  );
});

test('offline runs and explicit executables avoid browser downloads', () => {
  assert.deepEqual(browserInstall('chromium', '/path with spaces/chrome'), []);

  for (const value of ['1', 'true', 'YES']) {
    assert.deepEqual(browserInstall('firefox', undefined, value), []);
  }
});

test('the WASM build uses the browser manifest and the exact output path reported by Cargo', () => {
  const file = join('custom target', 'renamed_lib.wasm');

  const artifact = (manifest: string, ...filenames: string[]): string =>
    JSON.stringify({
      reason: 'compiler-artifact',
      manifest_path: manifest,
      filenames,
    });

  const unrelated = [
    'build output',
    artifact('another/Cargo.toml', 'dependency.wasm'),
    artifact(wasmManifest, 'library.rlib'),
    JSON.stringify({ reason: 'build-finished', success: true }),
  ].join('\r\n');

  assert.throws(() => wasmArtifact(unrelated), /no \.wasm file/);

  assert.equal(
    wasmArtifact(
      `${unrelated}\n${artifact(wasmManifest, 'library.rlib', file)}\n`,
    ),
    file,
  );
});

const metadata = (dependencies: string[] = ['used']): string =>
  JSON.stringify({
    packages: [
      { id: 'other', name: 'wasm-bindgen', version: '0.2.129' },
      { id: 'used', name: 'wasm-bindgen', version: '0.2.130' },
    ],
    resolve: {
      root: 'renamed',
      nodes: [{ id: 'renamed', dependencies }],
    },
  });

const bindgenRoot = join('.cache', 'wasm-bindgen', '0.2.130');

const localCli = resolve(
  bindgenRoot,
  'bin',
  process.platform === 'win32' ? 'wasm-bindgen.exe' : 'wasm-bindgen',
);

test('the locked WASM dependency selects a matching CLI without installing anything', () => {
  for (const match of ['wasm-bindgen', localCli]) {
    const cli = wasmBindgen({ RUSTUP_AUTO_INSTALL: '0' }, (file, args) => {
      if (file === 'cargo') {
        assert.deepEqual(args, [
          'metadata',
          '--locked',
          '--format-version',
          '1',
          '--manifest-path',
          wasmManifest,
          '--filter-platform',
          'wasm32-unknown-unknown',
        ]);

        return metadata();
      }

      assert.deepEqual(args, ['--version']);

      return file === match ? 'wasm-bindgen 0.2.130' : 'wasm-bindgen 0.2.129';
    });

    assert.equal(cli, match);
  }
});

test('a missing or mismatched CLI installs only the locked binary locally and checks it again', () => {
  for (const globalVersion of [
    undefined,
    'wasm-bindgen 0.2.129',
    'wasm-bindgen 0.2.1300',
  ]) {
    let installs = 0;

    const cli = wasmBindgen({}, (file, args) => {
      if (file === 'cargo') {
        if (args[0] === 'metadata') {
          return metadata();
        }

        assert.deepEqual(args, [
          'install',
          '--locked',
          '--root',
          bindgenRoot,
          '--version',
          '=0.2.130',
          '--bin',
          'wasm-bindgen',
          'wasm-bindgen-cli',
        ]);

        installs += 1;

        return '';
      }

      if (file === 'wasm-bindgen') {
        return globalVersion;
      }

      assert.equal(file, localCli);

      return installs > 0 ? 'wasm-bindgen 0.2.130' : undefined;
    });

    assert.equal(cli, localCli);
    assert.equal(installs, 1);
  }
});

test('ambiguous or unavailable Cargo metadata stops before any install', () => {
  for (const graph of [undefined, metadata([]), metadata(['used', 'other'])]) {
    assert.throws(
      () =>
        wasmBindgen({}, (file, args) => {
          assert.equal(file, 'cargo');
          assert.equal(args[0], 'metadata');

          return graph;
        }),
      /locked dependencies|one direct wasm-bindgen/,
    );
  }
});

test('disabled setup, failed downloads and an incompatible installed binary stop the build', () => {
  for (const mode of ['disabled', 'failed', 'mismatch']) {
    let installs = 0;

    const settings = {
      RUSTUP_AUTO_INSTALL: mode === 'disabled' ? '0' : '1',
    };

    assert.throws(
      () =>
        wasmBindgen(settings, (file, args) => {
          if (file !== 'cargo') {
            return 'wasm-bindgen 0.2.129';
          }

          if (args[0] === 'metadata') {
            return metadata();
          }

          installs += 1;

          return mode === 'failed' ? undefined : '';
        }),
      mode === 'mismatch'
        ? /Expected wasm-bindgen 0\.2\.130/
        : /cargo install .*--version =0\.2\.130/,
    );

    assert.equal(installs, Number(mode !== 'disabled'));
  }
});

const root = join('Rust tools', 'nightly');
const host = 'x86_64-unknown-linux-gnu';
const rustc = `${root}\r\n${host}`;
const llvm = ['llvm-profdata', 'llvm-cov'];
const component = ['component', 'add', 'llvm-tools-preview', '--toolchain'];

test('ready Rust coverage is offline and respects the selected host, paths and environment', () => {
  const settings = {
    RUSTUP_TOOLCHAIN: 'stable',
    RUSTUP_AUTO_INSTALL: '0',
    FreeDNA_COVERAGE_TOOLCHAIN: ' \u00a0',
  };

  const probes: string[] = [];

  const tools = coverageTools(settings, (file, args, env) => {
    assert.equal(env.RUSTUP_TOOLCHAIN, 'nightly');

    if (file === 'rustc') {
      return rustc;
    }

    assert.deepEqual(args, ['--version']);

    probes.push(file);

    return 'ok';
  });

  assert.equal(settings.RUSTUP_TOOLCHAIN, 'stable');
  assert.equal(tools.host, host);
  assert.deepEqual(probes, [tools.profdata, tools.cov]);

  assert.deepEqual(
    probes,
    llvm.map((name) =>
      join(
        root,
        'lib',
        'rustlib',
        host,
        'bin',
        process.platform === 'win32' ? `${name}.exe` : name,
      ),
    ),
  );
});

for (const missing of llvm) {
  test(`missing ${missing} installs and verifies LLVM for the requested nightly only`, () => {
    const nightly = 'nightly-2026-12-13';
    const installs: string[][] = [];
    const probes: string[] = [];

    coverageTools(
      { FreeDNA_COVERAGE_TOOLCHAIN: nightly },
      (file, args, env) => {
        assert.equal(env.RUSTUP_TOOLCHAIN, nightly);

        if (file === 'rustc') {
          return rustc;
        }

        if (file === 'rustup') {
          installs.push(args);

          return '';
        }

        probes.push(file);

        return file.includes(missing) && installs.length === 0
          ? undefined
          : 'ok';
      },
    );

    assert.deepEqual(installs, [[...component, nightly]]);
    assert.deepEqual(probes.slice(2), probes.slice(0, 2));
  });
}

test('a missing nightly gets a minimal toolchain including LLVM in one install', () => {
  let installed = false;

  coverageTools({}, (file, args) => {
    if (file === 'rustc') {
      return installed ? rustc : undefined;
    }

    if (file === 'rustup') {
      assert.deepEqual(args, [
        'toolchain',
        'install',
        'nightly',
        '--profile',
        'minimal',
        '--component',
        'llvm-tools-preview',
        '--no-self-update',
      ]);

      installed = true;
    }

    return 'ok';
  });

  assert.ok(installed);
});

test('disabled installs and download failures name the command that can repair the selected toolchain', () => {
  for (const enabled of ['0', '1']) {
    let attempts = 0;

    assert.throws(
      () =>
        coverageTools({ RUSTUP_AUTO_INSTALL: enabled }, (file) => {
          if (file === 'rustup') {
            attempts += 1;
          }

          return file === 'rustc' ? rustc : undefined;
        }),
      /rustup component add llvm-tools-preview --toolchain nightly/,
    );

    assert.equal(attempts, Number(enabled));
  }
});

test('invalid compiler output and a broken component fail before Cargo starts', () => {
  assert.throws(() => coverageTools({}, () => 'invalid'), /compiler and host/);

  assert.throws(
    () =>
      coverageTools({}, (file) => {
        if (file === 'rustc') {
          return rustc;
        }

        return file.includes('llvm-') ? undefined : '';
      }),
    /Repair llvm-tools-preview.*llvm-profdata.*llvm-cov/,
  );
});

test('formatting prepares only the selected nightly formatter and keeps stable unchanged', () => {
  const installs: string[][] = [];

  const settings = {
    FreeDNA_NIGHTLY: 'nightly-2026-12-13',
    RUSTUP_TOOLCHAIN: 'stable',
  };

  const env = formatTools(settings, (file, args) => {
    if (file === 'rustc') {
      return rustc;
    }

    if (file === 'rustup') {
      installs.push(args);

      return '';
    }

    assert.match(file, /(?:cargo-fmt|rustfmt)(?:\.exe)?$/);

    return installs.length > 0 ? 'ok' : undefined;
  });

  assert.equal(env.RUSTUP_TOOLCHAIN, settings.FreeDNA_NIGHTLY);
  assert.equal(settings.RUSTUP_TOOLCHAIN, 'stable');

  assert.deepEqual(installs, [
    ['component', 'add', 'rustfmt', '--toolchain', settings.FreeDNA_NIGHTLY],
  ]);
});
