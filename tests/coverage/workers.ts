import type { CoverageMapData } from 'istanbul-lib-coverage';

export type Scope = typeof globalThis & {
  __coverage__?: CoverageMapData;
  workerMaps?: CoverageMapData[];
};

export function collectWorkers(): void {
  const scope = globalThis as Scope;
  const channel = new BroadcastChannel('mydna-worker-coverage');

  if (typeof document === 'undefined') {
    scope.addEventListener(
      'message',
      ({ data }: MessageEvent<{ cancel?: boolean }>) => {
        if (data.cancel) {
          channel.postMessage(scope.__coverage__);
          channel.close();
        }
      },
    );
  } else {
    const maps: CoverageMapData[] = [];

    scope.workerMaps = maps;

    channel.onmessage = ({ data }: MessageEvent<CoverageMapData>): void => {
      maps.push(data);
    };
  }
}
