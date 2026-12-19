export function fixture(positive: boolean, spacing = 20_000): string {
  const rows = [
    '# genome build GRCh37',
    'rsid\tchromosome\tposition\tgenotype',
  ];

  for (let chr = 1; chr <= 2; chr += 1) {
    for (let i = 0; i < 500; i += 1) {
      const position = 1_000_000 + i * spacing + (i >= 350 ? 1_500_000 : 0);
      const genotype = positive && i < 180 ? 'AA' : 'AC';

      rows.push(`rs${chr}_${i}\t${chr}\t${position}\t${genotype}`);
    }
  }

  return `${rows.join('\n')}\n`;
}
