export const providers = [
  { name: '23andMe', formats: ['txt'] },
  { name: 'AncestryDNA', formats: ['txt'] },
  { name: 'MyHeritage', formats: ['csv', 'txt'] },
  { name: 'FamilyTreeDNA', formats: ['csv'] },
  { name: 'Living DNA', formats: ['txt', 'tsv'] }
] as const;
const rawFormats = [...new Set([...providers.flatMap(provider => provider.formats), 'vcf'])];
export const limits = { rawMiB: 128, reportMiB: 32, timeoutMs: 180_000 } as const;
const formats = [...rawFormats, 'json'];
export const acceptedFiles = formats.map(extension => `.${extension}`).join(',');
export const formatLabel = formats.join(' · ').toUpperCase();
export function checkFile(file: File, raw: boolean) {
  const maximum = raw ? limits.rawMiB : limits.reportMiB;
  if (file.size > maximum * 1024 * 1024) {
    throw Error(`${raw ? 'Input' : 'JSON report'} exceeds ${maximum} MiB.`);
  }
  if (raw && !rawFormats.some(ext => file.name.toLowerCase().endsWith(`.${ext}`))) {
    throw Error('Extract archives first. Select an uncompressed genotype file.');
  }
  if (!raw && !/\.json$/i.test(file.name)) {
    throw Error('Select a JSON report.');
  }
}
