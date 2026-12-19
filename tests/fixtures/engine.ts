import type { PlinkClient } from '../../contracts/plink-wasm';
import catalog from '../../frontend/src/domain/experiments.json';
import { fixture } from './genotypes';

const expectedBim = fixture(true)
  .trim()
  .split('\n')
  .slice(2)
  .map((row) => {
    const [, chr, bp] = row.split('\t');

    return `${[chr, `chr${chr}:${bp}`, 0, bp, 'A', 'C'].join('\t')}\n`;
  })
  .join('');

export async function createPlink(): Promise<PlinkClient> {
  const { recipe, upstream, version } = catalog[0];

  return {
    buildInfo: {
      recipeRevision: recipe,
      version,
      upstreamRevision: upstream,
    },

    async run(
      _: Parameters<PlinkClient['run']>[0],
      options: Parameters<PlinkClient['run']>[1],
    ): ReturnType<PlinkClient['run']> {
      const bim = options?.files.find(
        (file) => file.path === 'input.bim',
      )?.data;
      const bed = options?.files.find(
        (file) => file.path === 'input.bed',
      )?.data;

      if (
        bim !== expectedBim ||
        !(bed instanceof Uint8Array) ||
        bed.length !== 1_003 ||
        !bed.subarray(3).every((byte, i) => byte === (i % 500 < 180 ? 0 : 2))
      ) {
        throw new Error('Expected synthetic fixture');
      }

      const empty = {
        files: [],
        stdout: new Uint8Array(),
        stderr: new Uint8Array(),
      };

      if (self.name === 'bad-exit') {
        return { ...empty, exitCode: 7 };
      }

      if (self.name === 'missing-file') {
        return { ...empty, exitCode: 0 };
      }

      const header = '#IID CHROM POS1 ID1 ID2 NSNP\n';
      const row = 'SAMPLE 1 1000000 chr1:1000000 chr1:4580000 180\n';

      const data = new TextEncoder().encode(
        self.name === 'no-runs' ? header : `${header}${row}`,
      );

      return {
        exitCode: 0,
        files: [{ path: 'roh.hom', data }],
        stdout: new Uint8Array(),
        stderr: new Uint8Array(),
      };
    },

    dispose(): void {},
  };
}
