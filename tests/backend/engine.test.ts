import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inputs, type Prepared } from '../../contracts/codec.ts';
import { type PlinkJob, runPlink, runRoh } from '../../contracts/plink.ts';
import type { PlinkClient } from '../../contracts/plink-wasm.d.ts';
import { scoresFor } from '../../contracts/score.ts';

function stub(run: PlinkClient['run']): PlinkClient {
  return {
    buildInfo: {
      recipeRevision: 'rev',
      version: '2',
      upstreamRevision: 'base',
    },
    run,
    dispose(): void {},
  };
}

const bytes = new TextEncoder().encode('report');

const output = (path: string): { path: string; data: Uint8Array } => ({
  path,
  data: bytes,
});

const result = {
  exitCode: 0,
  files: [output('/work/roh.hom')],
  stdout: new Uint8Array(),
  stderr: new Uint8Array(),
};

const prepared: Prepared = {
  arguments: () => JSON.stringify(['--bfile', 'input']),
  bed: () => new Uint8Array([1, 2]),
  bim: () => 'bim',
  fam: () => 'fam',
  finish: (
    text: string,
    rev: string,
    version: string,
    upstream: string,
  ): string => JSON.stringify({ text, rev, version, upstream }),
  free(): void {},
};

test('a second PLINK job can request different arguments and multiple named outputs', async () => {
  const controller = new AbortController();

  const job: PlinkJob<number> = {
    name: 'frequency example',
    args: ['--freq'],
    files: [],
    outputs: ['a.afreq', 'b.log'],
    decode: (
      files: ReadonlyMap<string, Uint8Array>,
      build: PlinkClient['buildInfo'],
    ): number => {
      assert.deepEqual([...files.keys()], ['a.afreq', 'b.log']);
      assert.equal(build.version, '2');

      return files.size;
    },
  };

  const worker = stub(async (args, options) => {
    assert.deepEqual(args, job.args);
    assert.equal(options?.timeoutMs, 501);
    assert.equal(options?.signal, controller.signal);

    return {
      ...result,
      files: [output('tmp/a.afreq'), output('b.log'), output('extra')],
    };
  });

  assert.equal(
    await runPlink(worker, job, { signal: controller.signal, timeoutMs: 501 }),
    2,
  );

  await assert.rejects(runPlink(worker, job, { timeoutMs: 0 }), /timeout/);

  await assert.rejects(
    runPlink(
      stub(async () => result),
      job,
    ),
    /missing/,
  );

  await assert.rejects(
    runPlink(
      stub(async () => ({ ...result, exitCode: 9 })),
      job,
    ),
    /exit 9/,
  );

  await assert.rejects(
    runPlink(
      stub(async () => ({
        ...result,
        files: [output('a.afreq'), output('tmp/a.afreq')],
      })),
      job,
    ),
    /Ambiguous/,
  );

  await assert.rejects(
    runPlink(
      stub(async () => {
        controller.abort();

        return result;
      }),
      job,
      { signal: controller.signal },
    ),
    /abort/i,
  );
});

test('clear bytes and release exactly once, including invalid arguments and cancellation', async () => {
  const progress: number[] = [];
  let released = 0;

  const prepare = (): Prepared => ({
    ...prepared,
    free: () => {
      released += 1;
    },
  });

  const file = {
    filename: 'x.txt',
    bytes: new Uint8Array([7, 8]),
    assembly: 'auto',
  };

  const client = stub(async (args, options) => {
    assert.deepEqual([...file.bytes], [0, 0]);
    assert.deepEqual(args, ['--bfile', 'input']);
    assert.deepEqual(options?.outputs, ['roh.hom']);

    return result;
  });

  const run = await runRoh(client, prepare, file, {
    progress: (stage: 2 | 3): void => {
      progress.push(stage);
    },
  });

  assert.deepEqual(run.report, {
    text: 'report',
    rev: 'rev',
    version: '2',
    upstream: 'base',
  });
  assert.equal(released, 1);
  assert.deepEqual(progress, [2, 3]);

  file.bytes.fill(9);

  await assert.rejects(
    runRoh(
      client,
      () => {
        throw new Error('decode failed');
      },
      file,
    ),
    /decode failed/,
  );

  assert.deepEqual([...file.bytes], [0, 0]);
  assert.equal(released, 1);

  await assert.rejects(
    runRoh(client, () => ({ ...prepare(), arguments: () => '[false]' }), file),
    /arguments/,
  );

  assert.throws(
    () => inputs({ ...prepared, arguments: () => '{}' }),
    /arguments/,
  );

  await assert.rejects(
    runRoh(
      stub(async () => {
        throw new Error('interrupted');
      }),
      prepare,
      file,
    ),
    /interrupted/,
  );

  assert.equal(released, 3);

  await assert.rejects(
    runRoh(client, prepare, file, { signal: AbortSignal.abort() }),
    /abort/i,
  );

  assert.equal(released, 3);
});

test('a faulty report cannot supply a score', () => {
  assert.throws(() =>
    scoresFor({ denominator_bp: 10, total_roh_bp: 9, segments: [] }),
  );

  assert.throws(() =>
    scoresFor({ denominator_bp: 0, total_roh_bp: 0, segments: [] }),
  );
});
