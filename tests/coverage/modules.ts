import { transformWithOxc } from 'vite';

export async function isTypeOnly(
  source: string,
  file: string,
): Promise<boolean> {
  const { code } = await transformWithOxc(source, file, {
    typescript: { onlyRemoveTypeImports: true },
  });

  return /^(?:[\s;]|export\s*\{\s*\})*$/.test(code);
}
