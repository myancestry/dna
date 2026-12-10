import type { EngineFactory, EngineMessage, EngineRequest } from '../features/analysis/engine';

export const browserEngine: EngineFactory = (file, assembly, signal, progress) =>
  new Promise<unknown>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
    const send = (request: EngineRequest) => worker.postMessage(request);
    signal.addEventListener(
      'abort',
      () => {
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
        send({ cancel: true });
        setTimeout(() => worker.terminate(), 250);
        reject(signal.reason);
      },
      { once: true }
    );
    worker.onmessage = ({ data }: MessageEvent<EngineMessage>) => {
      if (data.type === 'event') {
        progress(data.completed);
      } else if (data.type === 'error') {
        reject(Error(data.message));
      } else {
        resolve(data.report);
      }
    };
    worker.onerror = () => reject(Error('Local analysis worker failed.'));
    worker.onmessageerror = () => reject(Error('Invalid worker message.'));
    send({ file, assembly, base: new URL(import.meta.env.BASE_URL, document.baseURI).href });
  });
