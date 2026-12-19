import { defaultTimeoutMs } from '../../../../contracts/plink.ts';

export const providers = [
  { name: '23andMe', formats: ['txt'] },
  { name: 'AncestryDNA', formats: ['txt'] },
  { name: 'MyHeritage', formats: ['csv', 'txt'] },
  { name: 'FamilyTreeDNA', formats: ['csv'] },
  { name: 'Living DNA', formats: ['txt', 'tsv'] },
] as const;

const rawFormats: string[] = [
  ...new Set([...providers.flatMap((provider) => provider.formats), 'vcf']),
];

export const limits = {
  rawMiB: 128,
  reportMiB: 32,
  timeoutMs: defaultTimeoutMs,
} as const;

const formats: string[] = [...rawFormats, 'json'];

export const acceptedFiles = formats
  .map((extension) => `.${extension}`)
  .join(',');

export const formatLabel = formats.join(' - ').toUpperCase();

export function checkFile(file: File, raw: boolean): void {
  const maximum = raw ? limits.rawMiB : limits.reportMiB;

  if (file.size > maximum * 1_024 * 1_024) {
    throw new Error(`${raw ? 'Input' : 'JSON report'} exceeds ${maximum} MiB.`);
  }

  if (
    raw &&
    !rawFormats.some((extension) =>
      file.name.toLowerCase().endsWith(`.${extension}`),
    )
  ) {
    throw new Error(
      'Extract archives first. Select an uncompressed genotype file.',
    );
  }

  if (!raw && !/\.json$/i.test(file.name)) {
    throw new Error('Select a JSON report.');
  }
}
