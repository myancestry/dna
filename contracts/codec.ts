export const codecName = 'codec';

const path = `engines/rust/${codecName}`;

export const codecScript = `${path}.js`;
export const codecBinary = `${path}_bg.wasm`;

export interface Prepared {
  bed(): Uint8Array;
  bim(): string;
  fam(): string;
  arguments(): string;
  finish(
    hom: string,
    revision: string,
    version: string,
    upstreamRevision: string,
  ): string;
  free(): void;
}

interface RustModule {
  default(options?: { module_or_path: Uint8Array }): Promise<unknown>;
  prepare(bytes: Uint8Array, filename: string, assembly: string): Prepared;
}

export async function loadCodec(
  url: URL,
  wasm?: Uint8Array,
): Promise<RustModule['prepare']> {
  const module: RustModule = await import(/* @vite-ignore */ url.href);

  await module.default(wasm ? { module_or_path: wasm } : undefined);

  return module.prepare;
}

export function inputs(data: Prepared): {
  args: string[];
  files: { path: string; data: string | Uint8Array }[];
} {
  const args: unknown = JSON.parse(data.arguments());

  if (
    !Array.isArray(args) ||
    !args.every((value: unknown): value is string => typeof value === 'string')
  ) {
    throw new Error('Invalid PLINK arguments from Rust.');
  }

  const files = [
    { path: 'input.bed', data: data.bed() },
    { path: 'input.bim', data: data.bim() },
    { path: 'input.fam', data: data.fam() },
  ];

  return { args, files };
}
