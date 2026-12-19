import { createHash } from 'node:crypto';
import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as v from 'valibot';

const root = fileURLToPath(new URL('../', import.meta.url));

export const required = [
  'build-info.mjs',
  'runtime/index.mjs',
  'runtime/worker.mjs',
  'runtime/execute.mjs',
  'dist/plink2/plink2.mjs',
  'dist/plink2/plink2.wasm',
  'dist/plink2/build-manifest.json',
  'recipe-source.tar.gz',
  'recipe-LICENSE',
  'recipe-THIRD_PARTY.md',
];

const hashSchema = v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/));

const receiptSchema = v.object({
  fingerprint: hashSchema,
  assets: v.record(v.string(), hashSchema),
  native: v.optional(v.array(v.string())),
});

export function verifyAssets(
  directory: string,
): v.InferOutput<typeof receiptSchema> {
  if (!lstatSync(directory).isDirectory()) {
    throw new Error('Invalid engine directory');
  }

  const receiptPath = join(directory, 'receipt.json');

  if (!lstatSync(receiptPath).isFile()) {
    throw new Error('Invalid PLINK receipt');
  }

  const receipt: unknown = JSON.parse(readFileSync(receiptPath, 'utf8'));

  if (!v.is(receiptSchema, receipt)) {
    throw new Error('Invalid PLINK build receipt');
  }

  const expected = new Map<string, string>();

  for (const [rawPath, hash] of Object.entries(receipt.assets)) {
    const path = rawPath.replaceAll('\\', '/');

    if (
      !path ||
      path.includes(':') ||
      path.split('/').some((part) => !part || part === '.' || part === '..') ||
      path === 'receipt.json' ||
      expected.has(path)
    ) {
      throw new Error('Invalid PLINK asset hash entry');
    }

    expected.set(path, hash);
  }

  for (const path of required) {
    if (!expected.has(path)) {
      throw new Error(`Missing PLINK release asset: ${path}`);
    }
  }

  const seen = new Set<string>();

  function walk(dir: string): void {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const stat = lstatSync(path);

      if (stat.isDirectory()) {
        walk(path);
      } else if (stat.isFile()) {
        const key = relative(directory, path).split(sep).join('/');

        if (key === 'receipt.json') {
          continue;
        }

        const actual = createHash('sha256')
          .update(readFileSync(path))
          .digest('hex');

        if (expected.get(key) !== actual) {
          throw new Error(`PLINK asset hash mismatch: ${key}`);
        }

        seen.add(key);
      } else {
        throw new Error(`Unexpected non-regular PLINK asset: ${path}`);
      }
    }
  }

  walk(directory);

  if (seen.size !== expected.size) {
    throw new Error('Missing assets listed in PLINK build receipt');
  }

  return receipt;
}

export function stagePlink(): void {
  let entry: string;

  try {
    entry = import.meta.resolve('plink-wasm');
  } catch (cause) {
    throw new Error(
      'Install your precompiled plink-wasm release in this repository first (see README).',
      { cause },
    );
  }

  const source = fileURLToPath(new URL('./engine/', entry));

  verifyAssets(source);

  stage('plink', (directory) => {
    cpSync(source, directory, {
      recursive: true,
      errorOnExist: true,
      force: false,
    });

    verifyAssets(directory);
  });
}

export function stage(
  name: 'rust' | 'plink',
  prepare: (directory: string) => void,
): void {
  const parent = join(root, 'frontend/public/engines');
  const destination = join(parent, name);

  mkdirSync(parent, { recursive: true });

  const temp = mkdtempSync(join(parent, `.${name}-stage-`));

  try {
    const staged = join(temp, 'engine');

    prepare(staged);
    rmSync(destination, { recursive: true, force: true });
    renameSync(staged, destination);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  stagePlink();
}
