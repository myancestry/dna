export interface PlinkClient {
  readonly buildInfo: {
    recipeRevision: string;
    version: string;
    upstreamRevision: string;
  };

  run(
    args: string[],
    options?: {
      files: { path: string; data: string | Uint8Array }[];
      outputs: string[];
      timeoutMs: number;
      signal?: AbortSignal;
    },
  ): Promise<{
    exitCode: number;
    stdout: Uint8Array;
    stderr: Uint8Array;
    files: readonly { path: string; data: Uint8Array }[];
  }>;

  dispose(): void;
}

export function createPlink(options: { assetBase: URL }): Promise<PlinkClient>;
