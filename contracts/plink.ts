import { inputs, type loadCodec } from './codec.ts';
import type { PlinkClient } from './plink-wasm.d.ts';

export const plinkDirectory = 'engines/plink/';
export const defaultTimeoutMs = 180_000;

type Options = NonNullable<Parameters<PlinkClient['run']>[1]>;

export type RunPolicy = Partial<Pick<Options, 'timeoutMs' | 'signal'>>;

export interface PlinkJob<T> {
  name: string;
  args: string[];
  files: Options['files'];
  outputs: string[];
  decode: (
    files: ReadonlyMap<string, Uint8Array>,
    build: PlinkClient['buildInfo'],
  ) => T;
}

export async function runPlink<T>(
  client: PlinkClient,
  job: PlinkJob<T>,
  { signal, timeoutMs = defaultTimeoutMs }: RunPolicy = {},
): Promise<T> {
  signal?.throwIfAborted();

  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError('Invalid PLINK timeout.');
  }

  const result = await client.run(job.args, {
    files: job.files,
    outputs: job.outputs,
    timeoutMs,
    signal,
  });

  signal?.throwIfAborted();

  if (result.exitCode !== 0) {
    throw new Error(
      `PLINK 2 ${job.name} execution failed (exit ${result.exitCode}).`,
    );
  }

  const outputs = new Map<string, Uint8Array>();

  for (const file of result.files) {
    const key = file.path.slice(file.path.lastIndexOf('/') + 1);

    if (!job.outputs.includes(key)) {
      continue;
    }

    if (outputs.has(key)) {
      throw new Error(`Ambiguous PLINK output: ${key}`);
    }

    outputs.set(key, file.data);
  }

  for (const name of job.outputs) {
    if (!outputs.has(name)) {
      throw new Error(`PLINK ${job.name} output missing. Expected ${name}.`);
    }
  }

  return job.decode(outputs, client.buildInfo);
}

type Prepare = Awaited<ReturnType<typeof loadCodec>>;

interface RawKit {
  bytes: Uint8Array;
  filename: string;
  assembly: string;
}

interface RohPolicy extends RunPolicy {
  progress?: (stage: 2 | 3) => void;
}

export async function runRoh(
  client: PlinkClient,
  prepare: Prepare,
  { bytes, filename, assembly }: RawKit,
  { progress, ...policy }: RohPolicy = {},
): Promise<{ args: string[]; report: unknown }> {
  let prepared: ReturnType<Prepare>;

  try {
    policy.signal?.throwIfAborted();
    prepared = prepare(bytes, filename, assembly);
  } finally {
    bytes.fill(0);
  }

  try {
    progress?.(2);

    const { args, files } = inputs(prepared);
    const output = 'roh.hom';

    const report = await runPlink(
      client,
      {
        name: 'ROH',
        args,
        files,
        outputs: [output],
        decode(
          values: ReadonlyMap<string, Uint8Array>,
          {
            recipeRevision,
            version,
            upstreamRevision,
          }: PlinkClient['buildInfo'],
        ): unknown {
          progress?.(3);

          const text = new TextDecoder().decode(values.get(output));

          return JSON.parse(
            prepared.finish(text, recipeRevision, version, upstreamRevision),
          );
        },
      },
      policy,
    );

    return { args, report };
  } finally {
    prepared.free();
  }
}
