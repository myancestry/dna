import type { PlinkClient } from '../../contracts/plink-wasm';
import { fixture } from './genotypes';

const expectedBim = fixture(true)
  .trim()
  .split('\n')
  .slice(2)
  .map(row => {
    const [, chr, bp] = row.split('\t');
    return `${[chr, `chr${chr}:${bp}`, 0, bp, 'A', 'C'].join('\t')}\n`;
  })
  .join('');
export async function createPlink(): Promise<PlinkClient> {
  return {
    buildInfo: { recipeRevision: 'a'.repeat(40), version: 'test', upstreamRevision: 'b'.repeat(40) },
    async run(_, options) {
      const bim = options?.files.find(f => f.path === 'input.bim')?.data;
      const bed = options?.files.find(f => f.path === 'input.bed')?.data;
      if (
        bim !== expectedBim ||
        !(bed instanceof Uint8Array) ||
        bed.length !== 1003 ||
        !bed.subarray(3).every((b, i) => b === (i % 500 < 180 ? 0 : 2))
      ) {
        throw Error('Expected synthetic fixture');
      }
      const empty = { files: [], stdout: new Uint8Array(), stderr: new Uint8Array() };
      if (self.name === 'bad-exit') {
        return { ...empty, exitCode: 7 };
      }
      if (self.name === 'missing-file') {
        return { ...empty, exitCode: 0 };
      }
      const data = new TextEncoder().encode(
        '#IID CHROM POS1 ID1 ID2 NSNP\nSAMPLE 1 1000000 chr1:1000000 chr1:4580000 180\n'
      );
      return {
        exitCode: 0,
        files: [{ path: 'roh.hom', data }],
        stdout: new Uint8Array(),
        stderr: new Uint8Array()
      };
    },
    dispose() {}
  };
}
