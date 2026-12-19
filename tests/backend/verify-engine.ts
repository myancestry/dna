import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPlink } from 'plink-wasm';
import { inputs } from '../../contracts/codec.ts';
import { type Report, validate } from '../../frontend/src/domain/report.ts';
import { interval } from '../../frontend/src/domain/roh.ts';
import { wasmManifest } from '../../scripts/rust.ts';
import { verifyAssets } from '../../scripts/stage-plink.ts';
import { fixture } from '../fixtures/genotypes.ts';
import { loadTestCodec } from './load-codec.ts';

const root = resolve('.');
const publicDir = join(root, 'frontend/public/engines');
const expectedPath = join(root, '.cache/expected-reports.json');

await rm(expectedPath, { force: true });

const nativePath = process.env.PLINK_NATIVE
  ? resolve(process.env.PLINK_NATIVE)
  : undefined;

const patchedPath = process.env.PLINK_PATCHED_NATIVE
  ? resolve(process.env.PLINK_PATCHED_NATIVE)
  : undefined;

if (
  process.argv.includes('--require-native') &&
  (!nativePath || !patchedPath)
) {
  throw new Error(
    'Set PLINK_NATIVE and PLINK_PATCHED_NATIVE to the exact producer build executables.',
  );
}

if (patchedPath && !nativePath) {
  throw new Error('PLINK_PATCHED_NATIVE also requires PLINK_NATIVE.');
}

if (nativePath) {
  const receipt = verifyAssets(join(publicDir, 'plink'));

  for (const [index, executable] of [nativePath, patchedPath].entries()) {
    if (!executable) {
      continue;
    }

    const actual = createHash('sha256')
      .update(await readFile(executable))
      .digest('hex');

    assert.equal(
      actual,
      receipt.native?.[index],
      'Native binary does not match installed release receipt',
    );
  }
}

const plink: Awaited<ReturnType<typeof createPlink>> = await createPlink({
  assetBase: pathToFileURL(`${join(publicDir, 'plink')}/`),
});

const decoder = new TextDecoder();
const outputs = ['roh.hom', 'roh.hom.indiv', 'roh.hom.summary'];

const normal = (text: string): string[] => {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((row) => row.trim().replace(/\s+/g, ' '));

  return [...rows.slice(0, 1), ...rows.slice(1).sort()];
};

try {
  const { recipeRevision, version, upstreamRevision } = plink.buildInfo;
  const versionResult = await plink.run(['--version']);

  assert.equal(versionResult.exitCode, 0);
  assert.match(
    decoder.decode(versionResult.stdout) + decoder.decode(versionResult.stderr),
    /PLINK/i,
  );

  console.log(
    `Installed PLINK ${version}; upstream ${upstreamRevision}; recipe ${recipeRevision}`,
  );

  const prepare = await loadTestCodec();
  const expected: Record<string, Report> = {};

  for (const [key, positive, spacing] of [
    ['positive', true, 20_000],
    ['negative', false, 20_000],
    ['short', true, 4_000],
  ] as const) {
    const dir = join(root, '.cache/fixtures', key);

    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });

    const text = fixture(positive, spacing);

    await writeFile(join(dir, 'fixture.txt'), text);

    const stage = (): void => {
      execFileSync(
        'cargo',
        [
          'run',
          '--locked',
          '-q',
          '--manifest-path',
          wasmManifest,
          '--example',
          'stage_fixture',
          '--',
          dir,
        ],
        {
          cwd: root,
          stdio: 'inherit',
        },
      );
    };

    stage();

    const expectedArgs: unknown = JSON.parse(
      await readFile(join(dir, 'args.json'), 'utf8'),
    );

    const prepared = prepare(
      new TextEncoder().encode(text),
      'fixture.txt',
      'GRCh37',
    );

    try {
      const { args, files } = inputs(prepared);

      assert.deepEqual(args, expectedArgs);
      assert.equal(args[args.indexOf('--homozyg-kb') + 1], '500.000');

      for (const file of files) {
        assert.deepEqual(
          Buffer.from(file.data),
          await readFile(join(dir, file.path)),
        );
      }

      const result = await plink.run(args, {
        files,
        outputs,
        timeoutMs: 180_000,
      });

      assert.equal(result.exitCode, 0);

      const wasm: Record<string, string> = {};

      for (const file of result.files) {
        wasm[file.path.split('/').pop() ?? ''] = decoder.decode(file.data);
      }

      for (const name of outputs) {
        assert.equal(typeof wasm[name], 'string', `Missing output ${name}`);
      }

      if (nativePath) {
        const native = async (
          executable: string,
        ): Promise<Record<string, string>> => {
          for (const output of outputs) {
            await rm(join(dir, output), { force: true });
          }

          execFileSync(executable, args, {
            cwd: dir,
            stdio: 'inherit',
            timeout: 180_000,
          });

          return Object.fromEntries(
            await Promise.all(
              outputs.map(async (name) => [
                name,
                await readFile(join(dir, name), 'utf8'),
              ]),
            ),
          );
        };

        const original = await native(nativePath);
        const patched = patchedPath ? await native(patchedPath) : undefined;

        for (const name of outputs) {
          assert.deepEqual(
            normal(wasm[name]),
            normal(original[name]),
            `WASM/native mismatch ${key} ${name}`,
          );

          if (patched) {
            assert.deepEqual(
              normal(patched[name]),
              normal(original[name]),
              `Patched/native mismatch ${key} ${name}`,
            );
          }
        }
      }

      const report = validate(
        JSON.parse(
          prepared.finish(
            wasm['roh.hom'],
            recipeRevision,
            version,
            upstreamRevision,
          ),
        ),
      );

      assert.equal(
        report.segments.length > 0,
        positive,
        `Unexpected segment count ${key}`,
      );

      if (key === 'short') {
        assert.ok(
          report.segments.some((segment) => {
            const length = interval(segment);

            return length >= 500_000 && length < 1_000_000;
          }),
          'Short-only fixture must exercise 0.5–1 Mb detection',
        );
      }

      await writeFile(join(dir, 'roh.hom'), wasm['roh.hom']);

      stage();

      const nativeReport: unknown = JSON.parse(
        await readFile(join(dir, 'report.json'), 'utf8'),
      );

      const {
        engine_revision,
        engine_version,
        upstream_revision,
        roh_maf_min,
        ...scientific
      } = report;

      assert.deepEqual(scientific, nativeReport);

      expected[key] = report;

      console.log(`PASS ${key}: ${report.segments.length} ROH segments`);
    } finally {
      prepared.free();
    }
  }

  await writeFile(expectedPath, JSON.stringify(expected));

  console.log(
    nativePath
      ? 'Independent native comparison passed for these fixtures.'
      : 'Package integration passed; independent native parity was NOT run.',
  );
} finally {
  plink.dispose();
}
