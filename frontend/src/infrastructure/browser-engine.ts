import type {
  EngineFactory,
  EngineMessage,
  EngineRequest,
} from '../features/analysis/engine';

export const browserEngine: EngineFactory = (
  file: Parameters<EngineFactory>[0],
  assembly: Parameters<EngineFactory>[1],
  signal: Parameters<EngineFactory>[2],
  progress: Parameters<EngineFactory>[3],
): Promise<unknown> =>
  new Promise<unknown>((resolve, reject) => {
    signal.throwIfAborted();

    const worker = new Worker(
      new URL('./analysis.worker.ts', import.meta.url),
      { type: 'module' },
    );

    const send = (request: EngineRequest): void => {
      worker.postMessage(request);
    };

    function finish(): void {
      signal.removeEventListener('abort', cancel);

      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;

      setTimeout(() => worker.terminate(), 250);

      send({ cancel: true });
    }

    function cancel(): void {
      finish();
      reject(signal.reason);
    }

    function fail(reason: unknown): void {
      finish();
      reject(reason);
    }

    signal.addEventListener('abort', cancel, { once: true });

    worker.onmessage = ({ data }: MessageEvent<EngineMessage>): void => {
      if (data.type === 'event') {
        progress(data.completed);
      } else if (data.type === 'error') {
        fail(new Error(data.message));
      } else {
        finish();
        resolve(data.report);
      }
    };

    worker.onerror = (): void => {
      fail(new Error('Local analysis worker failed.'));
    };

    worker.onmessageerror = (): void => {
      fail(new Error('Invalid worker message.'));
    };

    try {
      send({
        file,
        assembly,
        base: new URL(import.meta.env.BASE_URL, document.baseURI).href,
      });
    } catch (error) {
      fail(error);
    }
  });
