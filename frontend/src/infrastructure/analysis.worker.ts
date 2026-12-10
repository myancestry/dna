import type { PlinkClient } from 'plink-wasm';
import { codecScript } from '../../../contracts/codec';
import type { EngineMessage, EngineRequest } from '../features/analysis/engine';
import { checkFile, limits } from '../features/analysis/files';
import { inputs, loadCodec, type Prepared } from './codec';

declare const self: DedicatedWorkerGlobalScope;
const send = (message: EngineMessage) => self.postMessage(message);
const controller = new AbortController();
let started = false;
const event = (index: number) => send({ type: 'event', completed: index + 1 });

async function execute({ file, assembly, base }: Exclude<EngineRequest, { cancel: true }>): Promise<void> {
  let prepared: Prepared | undefined;
  let plink: PlinkClient | undefined;
  let bytes: Uint8Array | undefined;

  try {
    checkFile(file, true);
    if (!self.crossOriginIsolated) {
      throw new Error(
        'PLINK 2 requires cross-origin isolation. Use the supported isolated development or Pages build.'
      );
    }
    bytes = new Uint8Array(await file.arrayBuffer());
    controller.signal.throwIfAborted();
    event(0);

    const url = (path: string) => new URL(path, base);
    const prepare = await loadCodec(url(codecScript));
    controller.signal.throwIfAborted();
    event(1);

    prepared = prepare(bytes, file.name, assembly);
    bytes.fill(0);
    bytes = undefined;
    event(2);

    const { createPlink } = await import('plink-wasm');
    controller.signal.throwIfAborted();
    plink = await createPlink({ assetBase: url('engines/plink/') });
    controller.signal.throwIfAborted();
    const { args, files } = inputs(prepared);
    const result = await plink.run(args, {
      files,
      outputs: ['roh.hom'],
      signal: controller.signal,
      timeoutMs: limits.timeoutMs
    });
    if (result.exitCode !== 0) {
      throw new Error(
        `PLINK 2 ROH execution failed (exit ${result.exitCode}). No alternative detector was used.`
      );
    }
    const hom = result.files.find(output => output.path.split('/').pop() === 'roh.hom');
    if (!hom) {
      throw new Error('PLINK ROH output missing.');
    }
    event(3);

    const { recipeRevision, version, upstreamRevision } = plink.buildInfo;
    const report: unknown = JSON.parse(
      prepared.finish(new TextDecoder().decode(hom.data), recipeRevision, version, upstreamRevision)
    );
    controller.signal.throwIfAborted();
    event(4);
    event(5);
    send({ type: 'result', report });
  } catch (error) {
    if (!controller.signal.aborted) {
      send({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : typeof error === 'string'
              ? error
              : 'Unable to run local PLINK analysis.'
      });
    }
  } finally {
    bytes?.fill(0);
    try {
      prepared?.free();
    } finally {
      plink?.dispose();
    }
  }
}

self.onmessage = ({ data }: MessageEvent<EngineRequest>) => {
  if ('cancel' in data) {
    controller.abort();
    return;
  }
  if (started) {
    return;
  }
  started = true;
  void execute(data);
};
