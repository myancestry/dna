import { readFile } from 'node:fs/promises';
import { codecBinary, codecScript, loadCodec } from '../../contracts/codec.ts';

export async function loadTestCodec(): Promise<
  Awaited<ReturnType<typeof loadCodec>>
> {
  const root = new URL('../../frontend/public/', import.meta.url);

  return loadCodec(
    new URL(codecScript, root),
    await readFile(new URL(codecBinary, root)),
  );
}
