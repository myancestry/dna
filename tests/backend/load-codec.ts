import { readFile } from 'node:fs/promises';
import { codecBinary, codecScript } from '../../contracts/codec.ts';
import { loadCodec } from '../../frontend/src/infrastructure/codec.ts';

export async function loadTestCodec() {
  const root = new URL('../../frontend/public/', import.meta.url);
  return loadCodec(new URL(codecScript, root), await readFile(new URL(codecBinary, root)));
}
