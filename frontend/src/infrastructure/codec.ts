import { array, parse, string } from 'valibot';
import type { Assembly } from '../domain/report.ts';

export interface Prepared {
  bed(): Uint8Array;
  bim(): string;
  fam(): string;
  arguments(): string;
  finish(hom: string, revision: string, version: string, upstreamRevision: string): string;
  free(): void;
}
interface RustModule {
  default(options?: { module_or_path: Uint8Array }): Promise<unknown>;
  prepare(bytes: Uint8Array, filename: string, assembly: Assembly): Prepared;
}
export async function loadCodec(url: URL, wasm?: Uint8Array) {
  const module: RustModule = await import(/* @vite-ignore */ url.href);
  await module.default(wasm ? { module_or_path: wasm } : undefined);
  return module.prepare;
}

export function inputs(data: Prepared) {
  const args = parse(array(string()), JSON.parse(data.arguments()));
  const files = [
    { path: 'input.bed', data: data.bed() },
    { path: 'input.bim', data: data.bim() },
    { path: 'input.fam', data: data.fam() }
  ];
  return { args, files };
}
