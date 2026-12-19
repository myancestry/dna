import {
  globSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { relative, resolve } from 'node:path';
import instrument from 'istanbul-lib-instrument';
import { build, type Plugin } from 'vite';
import { isTypeOnly } from './modules.ts';
import { collectWorkers } from './workers.ts';

const root = resolve('frontend/src');
const out = resolve('.cache/coverage/app');
const work = resolve('.cache/coverage/frontend');

for (const path of [work, 'coverage/frontend']) {
  rmSync(path, { recursive: true, force: true });
}

mkdirSync(`${work}/runs`, { recursive: true });

const files = new Set<string>();

const instrumentSource = (unit = false): Plugin => ({
  name: 'coverage',
  enforce: 'post',

  transform(code: string, id: string): { code: string; map: null } | undefined {
    if (!id.startsWith(`${root}/`) || !/\.(?:svelte|ts)$/.test(id)) {
      return;
    }

    const compiler = instrument.createInstrumenter({
      esModules: true,
      coverageGlobalScope: 'globalThis',
      coverageGlobalScopeFunc: false,
      compact: true,
    });

    const js = compiler.instrumentSync(code, id);
    const map = this.getCombinedSourcemap();

    if (unit) {
      const original = JSON.parse(
        readFileSync(
          `${work}/${encodeURIComponent(relative(root, id))}.json`,
          'utf8',
        ),
      ) as {
        coverage: ReturnType<typeof compiler.lastFileCoverage>;
      };

      for (const property of ['branchMap', 'fnMap', 'statementMap'] as const) {
        if (
          JSON.stringify(original.coverage[property]) !==
          JSON.stringify(compiler.lastFileCoverage()[property])
        ) {
          throw new Error(`Instrumentation differs for ${id} ${property}`);
        }
      }

      return { code: js, map: null };
    }

    files.add(id);

    writeFileSync(
      `${work}/${encodeURIComponent(relative(root, id))}.json`,
      JSON.stringify({ coverage: compiler.lastFileCoverage(), map }),
    );

    return { code: js, map: null };
  },
});

await build({
  mode: 'coverage',
  define: {
    'import.meta.env.VITE_SOURCE_URL': JSON.stringify(
      'https://example.org/mydna',
    ),
  },
  plugins: [instrumentSource()],
  resolve: {
    alias: {
      'plink-wasm': resolve('tests/fixtures/engine.ts'),
    },
  },
  worker: {
    plugins: () => [instrumentSource()],
    rolldownOptions: {
      output: {
        footer: (chunk: { isEntry: boolean }): string =>
          chunk.isEntry ? `(${collectWorkers.toString()})();` : '',
      },
    },
  },
  build: {
    outDir: out,
    sourcemap: 'hidden',
    minify: false,
    rolldownOptions: {
      preserveEntrySignatures: 'strict',
      input: {
        viewer: resolve(root, 'viewer.ts'),
        'language-suite': resolve('tests/coverage/browser.ts'),
      },
      output: {
        entryFileNames: '[name].js',
      },
    },
  },
});

for (const file of globSync(`${root}/**/*.{ts,svelte}`)) {
  if (
    files.has(file) ||
    (file.endsWith('.ts') &&
      (await isTypeOnly(readFileSync(file, 'utf8'), file)))
  ) {
    continue;
  }

  throw new Error(`Missing frontend module in coverage build: ${file}`);
}

writeFileSync(
  `${out}/viewer.html`,
  [
    '<!doctype html>',
    '<html lang="en-GB">',
    '<title>Viewer</title>',
    '<body>',
    '<div id="app"></div>',
    '<script type="module" src="./viewer.js"></script>',
    '</body>',
    '</html>',
  ].join(''),
);

await build({
  configFile: false,
  mode: 'coverage',
  plugins: [instrumentSource(true)],
  build: {
    ssr: resolve('tests/coverage/unit.ts'),
    outDir: resolve('.cache/coverage/unit'),
    minify: false,
    rolldownOptions: {
      output: {
        codeSplitting: false,
        entryFileNames: 'suite.js',
      },
    },
  },
});
