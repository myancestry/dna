export function fixture(positive: boolean, spacing = 20000) {
  const rows = ['# genome build GRCh37', 'rsid\tchromosome\tposition\tgenotype'];
  for (let chr = 1; chr <= 2; chr++) {
    for (let i = 0; i < 500; i++) {
      rows.push(
        `rs${chr}_${i}\t${chr}\t${1000000 + i * spacing + (i >= 350 ? 1500000 : 0)}\t${positive && i < 180 ? 'AA' : 'AC'}`
      );
    }
  }
  return `${rows.join('\n')}\n`;
}
