import type { PlinkClient } from 'plink-wasm';
import { codecScript, loadCodec } from '../../../contracts/codec';
import { plinkDirectory, runRoh } from '../../../contracts/plink';
import type { EngineMessage, EngineRequest } from '../features/analysis/engine';
import { checkFile, limits } from '../features/analysis/files';

declare const self: DedicatedWorkerGlobalScope;

const controller = new AbortController();

let started = false;

const send = (message: EngineMessage): void => self.postMessage(message);

const event = (index: number): void =>
  send({ type: 'event', completed: index + 1 });

async function execute({
  file,
  assembly,
  base,
}: Exclude<EngineRequest, { cancel: true }>): Promise<void> {
  let plink: PlinkClient | undefined;
  let bytes: Uint8Array | undefined;

  try {
    checkFile(file, true);

    if (!self.crossOriginIsolated) {
      throw new Error(
        'PLINK 2 requires cross-origin isolation. Use the supported isolated development or Pages build.',
      );
    }

    bytes = new Uint8Array(await file.arrayBuffer());

    controller.signal.throwIfAborted();
    event(0);

    const url = (path: string): URL => new URL(path, base);
    const prepare = await loadCodec(url(codecScript));

    controller.signal.throwIfAborted();
    event(1);

    const { createPlink } = await import('plink-wasm');

    controller.signal.throwIfAborted();

    plink = await createPlink({ assetBase: url(plinkDirectory) });

    const { report } = await runRoh(
      plink,
      prepare,
      { bytes, filename: file.name, assembly },
      {
        signal: controller.signal,
        timeoutMs: limits.timeoutMs,
        progress: event,
      },
    );

    event(4);
    event(5);

    send({ type: 'result', report });
  } catch (error) {
    if (!controller.signal.aborted) {
      let message = 'Unable to run local PLINK analysis.';

      if (error instanceof Error) {
        message = error.message;
      } else if (typeof error === 'string') {
        message = error;
      }

      send({ type: 'error', message });
    }
  } finally {
    bytes?.fill(0);
    plink?.dispose();
  }
}

self.onmessage = ({ data }: MessageEvent<EngineRequest>): void => {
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
