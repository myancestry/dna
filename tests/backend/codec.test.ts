import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  codecBinary,
  codecScript,
  inputs,
  loadCodec,
} from '../../contracts/codec.ts';
import { dashboard } from '../../frontend/src/domain/dashboard.ts';
import { validate } from '../../frontend/src/domain/report.ts';
import {
  checkFile,
  providers,
} from '../../frontend/src/features/analysis/files.ts';
import { fixture } from '../fixtures/genotypes.ts';
import { loadTestCodec } from './load-codec.ts';

const prepare: Awaited<ReturnType<typeof loadTestCodec>> =
  await loadTestCodec();
const header = '#IID CHROM POS1 ID1 ID2 NSNP\n';

test('the codec fetches its WASM beside the script when no bytes are supplied', async (t) => {
  const root = new URL('../../frontend/public/', import.meta.url);
  const binary = new URL(codecBinary, root);

  const request = t.mock.method(
    globalThis,
    'fetch',
    async (url: URL): Promise<Response> => {
      assert.equal(url.href, binary.href);

      return new Response(await readFile(binary), {
        headers: { 'Content-Type': 'application/wasm' },
      });
    },
  );

  const prepareFromUrl = await loadCodec(
    new URL(`${codecScript}?browser`, root),
  );

  assert.equal(request.mock.callCount(), 1);

  const data = prepareFromUrl(
    new TextEncoder().encode(fixture(true)),
    'fixture.txt',
    'GRCh37',
  );

  try {
    assert.deepEqual(
      data.bed().subarray(0, 3),
      new Uint8Array([0x6c, 0x1b, 1]),
    );
  } finally {
    data.free();
  }
});

for (const bom of ['', '\uFEFF']) {
  test(`Rust WASM report round trip ${bom ? 'with BOM' : 'without BOM'}`, () => {
    const data = prepare(
      new TextEncoder().encode(bom + fixture(true)),
      'fixture.txt',
      'GRCh37',
    );

    try {
      const { args, files } = inputs(data);

      assert.equal(files.length, 3);
      assert.equal(args[args.indexOf('--homozyg-kb') + 1], '500.000');

      const read = (row: string): ReturnType<typeof validate> =>
        validate(
          JSON.parse(
            data.finish(header + row, 'a'.repeat(40), 'test', 'b'.repeat(40)),
          ),
        );

      const report = read('SAMPLE 1 1000000 chr1:1000000 chr1:4580000 180\n');

      assert.equal(report.total_roh_bp, 3_580_001);
      assert.equal(report.marker_panel_sha256?.length, 64);
      assert.equal(report.engine_revision, 'a'.repeat(40));
      assert.equal(report.upstream_revision, 'b'.repeat(40));
      assert.equal(report.roh_maf_min, 0);
      assert.equal(dashboard(report, 500_000).count, 1);
      assert.equal(dashboard(report, 5_000_000).count, 0);
      assert.equal(read('').f_roh, 0);
      assert.throws(() => read('SAMPLE 1 1 chr1:1 chr1:2 2\n'));
    } finally {
      data.free();
    }
  });
}

type Kit = (typeof providers)[number];

const livingDNA =
  'rsid\tchromosome\tposition\tgenotype\nrs1\t1\t100001\tAA\nrs2\t1\t200001\tCT\nrs3\t1\t300001\t--';

const exportsByKit: {
  [K in Kit as K['name']]: Record<K['formats'][number], string>;
} = {
  '23andMe': {
    txt: '# rsid\tchromosome\tposition\tgenotype\nrs1\t1\t100001\tAA\nrs2\t1\t200001\tCT\nrs3\t1\t300001\t--',
  },
  AncestryDNA: {
    txt: 'rsid\tchromosome\tposition\tallele1\tallele2\nrs1\t1\t100001\tA\tA\nrs2\t1\t200001\tC\tT\nrs3\t1\t300001\t0\t0',
  },
  MyHeritage: {
    csv: '"RSID","CHROMOSOME","POSITION","RESULT"\r\n"rs1","1","100001","AA"\r\n"rs2","1","200001","CT"\r\n"rs3","1","300001","--"',
    txt: 'rsID\tChromosome\tPosition\tAllele 1\tAllele 2\nrs1\t1\t100001\tA\tA\nrs2\t1\t200001\tC\tT',
  },
  FamilyTreeDNA: {
    csv: 'RSID,CHROMOSOME,POSITION,RESULT\nrs1,1,100001,AA\nrs2,1,200001,CT',
  },
  'Living DNA': {
    txt: livingDNA,
    tsv: livingDNA,
  },
};

for (const provider of providers) {
  for (const [format, body] of Object.entries(exportsByKit[provider.name])) {
    test(`Autosomal import - ${provider.name} - ${format}`, () => {
      const file = new File([body], `sample.${format}`);

      checkFile(file, true);

      const data = prepare(new TextEncoder().encode(body), file.name, 'auto');

      try {
        const report = validate(
          JSON.parse(
            data.finish(header, 'a'.repeat(40), 'test', 'b'.repeat(40)),
          ),
        );

        assert.equal(report.homozygous_snps, 1);
        assert.equal(report.heterozygous_snps, 1);
        assert.equal(report.denominator_bp, 100_001);
      } finally {
        data.free();
      }
    });
  }
}

test('WASM preparation rejects invalid assemblies and unusable input', () => {
  const bytes = new TextEncoder().encode(fixture(true));

  assert.throws(() => prepare(bytes, 'fixture.txt', 'invalid-assembly'));
  assert.throws(() => prepare(new Uint8Array(), 'empty.txt', 'GRCh37'));
  assert.throws(() => prepare(new Uint8Array([0xff]), 'invalid.txt', 'GRCh37'));
});
