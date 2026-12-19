import type { Dashboard } from '../../domain/dashboard';
import { pageTitle } from '../../i18n/languages';
import { locale, tr } from '../../i18n/locale';
import { decimal, fixed, fmt, pct } from '../../shared/format/numbers';
import { type Anchor, createPdf, height as H, width as P } from './pdf';

export function makeJournal(model: Dashboard): Uint8Array<ArrayBuffer> {
  const section = tr('Ancestry Analysis');
  const denominator = fmt(model.denominator / 1_000_000);
  const lengthText = (n: number): string =>
    n > 0 && n < 0.01 ? `<${fixed(0.01)}` : fixed(n);
  const L = 40;
  const R = P - L;
  const W = P - 80;
  const paper = 'FCFAF4';
  const ink = '272620';
  const muted = '605E55';
  const accent = 'AA4024';
  const line = 'DAD4C8';
  const pale = 'EAE6DD';
  const secondary = 'D69967';
  const faint = 'F4EDDF';

  const { txt, rule, rect, finish, bytes } = createPdf(ink, line);

  const label = (
    x: number,
    y: number,
    s: string,
    color = accent,
    anchor: Anchor = 'start',
  ): number =>
    txt(x, y, s, 8.7, 'b', color, anchor, 1.05, y === 114 ? 146 : 235);

  const note = (
    x: number,
    y: number,
    s: string,
    color = muted,
    anchor: Anchor = 'start',
  ): number =>
    txt(
      x,
      y,
      s,
      9.5,
      's',
      color,
      anchor,
      0,
      y === 385 ? 235 : y === 170 ? (x < 100 ? 110 : 165) : 515,
    );

  const heading = (x: number, y: number, s: string): number =>
    txt(x, y, s, 18, 't', ink, 'start', -0.34, 236);

  function page(n: number): void {
    rect(0, 0, P, H, paper);
    [7, 15, 20, 13, 6].forEach((a, i) => {
      rule(
        L + 1 + i * 3.8 - a * 0.13,
        40 + a / 2,
        L + 1 + i * 3.8 + a * 0.13,
        40 - a / 2,
        accent,
        2.1,
      );
    });
    txt(65, 46, 'FreeDNA', 16, 'b', ink, 'start', -0.7);
    rule(137, 34, 137, 47, muted, 0.7);
    txt(147, 46, section, 15, 'i', accent, 'start', 0, 230);
    label(
      R,
      44,
      `${model.method.toUpperCase()}   /   ${model.assembly}`,
      muted,
      'end',
    );
    rule(L, 63, R, 63, ink, 0.9);
    rule(L, 792, R, 792, ink, 0.8);
    txt(L, 811, 'FreeDNA', 9, 'b');
    note(L + 41, 811, `/   ${section}`);
    txt(
      R,
      811,
      `${decimal(0)}${decimal(n)}   /   ${decimal(0)}${decimal(2)}`,
      10,
      'b',
      accent,
      'end',
      0.7,
    );
  }

  const min = model.minimum;
  const minStr = `${decimal(min)} Mb`;

  page(1);
  const title = tr('Shared Ancestry');
  // Myanmar vowels and digits can descend well below the Latin baseline.
  const myanmar = locale.current.language === 'my';
  const split = ['en-GB', 'en-US', 'de'].includes(locale.current.language);
  if (split) {
    const size = locale.current.language === 'de' ? 34 : 38;
    const [prefix, suffix] = title.split(' ');
    const first = txt(L - 1, 119, `${prefix} `, size, 't', ink, 'start', -1.45);
    txt(first, 119, suffix, size, 'i', ink, 'start', -1.4);
  } else {
    txt(
      L - 1,
      myanmar ? 112 : 119,
      title,
      myanmar ? 31 : 36,
      't',
      ink,
      'start',
      -0.55,
      397,
    );
  }

  for (let j = 0; j <= 47; j += 1) {
    const x = R - 101 + 2 * j;
    const y = 103 + Math.cos(j * 0.136) * 3;
    const dy = 22 * Math.cos(j * 0.136);
    rule(
      x - 0.09 * dy,
      y - dy,
      x + 0.09 * dy,
      y + dy,
      j < 24 ? secondary : accent,
      0.78,
    );
    rect(x - 0.09 * dy - 0.78, y - dy - 0.78, 1.56, 1.56, accent);
    rect(x + 0.09 * dy - 0.78, y + dy - 0.78, 1.56, 1.56, accent);
  }
  txt(
    L,
    145,
    tr(
      'A run of homozygosity (ROH) is a stretch of DNA with matching copies at the tested markers.',
    ),
    11,
    's',
    muted,
  );
  rule(L, 167, R, 167);
  label(L, 193, model.flagged ? tr('Estimated F-ROH') : tr('GENOME IN RUNS'));
  label(R, 193, tr('MINIMUM LENGTH   /   ') + minStr, accent, 'end');
  if (model.score.endsWith('%')) {
    const endScore = txt(
      L - 3,
      myanmar ? 247 : 257,
      model.score.slice(0, -1).trimEnd(),
      myanmar ? 43 : model.fraction >= 0.1 ? 45 : 60,
      't',
      accent,
      'start',
      -2.8,
      145,
    );
    txt(endScore + 3, myanmar ? 247 : 257, '%', 34, 't', accent);
  } else {
    txt(L - 3, 257, model.score, 48, 't', accent, 'start', -1, 174);
  }
  rule(221, 208, 221, 265);
  (
    [
      [
        242,
        fmt(model.count),
        model.count === 1 ? tr('Qualifying run') : tr('Qualifying runs'),
      ],
      [346, lengthText(model.total), tr('Total length (Mb)')],
      [
        464,
        model.count > 0 ? lengthText(model.longest) : '—',
        tr('Longest (Mb)'),
      ],
    ] as const
  ).forEach(([x, v, title]) => {
    txt(
      x,
      236,
      v,
      String(v).length > 7 ? 14 : String(v).length > 5 ? 18 : 24,
      't',
      ink,
      'start',
      -0.7,
    );
    txt(x, 257, title, 10, 's', muted, 'start', 0, 93);
  });
  txt(
    L,
    292,
    tr(
      'F-ROH is the total length of qualifying runs divided by the genome length used for analysis.',
    ),
    10.5,
    's',
    ink,
  );
  txt(
    L,
    309,
    tr(
      'The denominator is {0} Mb. One megabase (Mb) equals one million base pairs.',
      denominator,
    ),
    10.5,
    's',
    muted,
  );
  rule(L, 332, R, 332, ink, 0.8);
  const mid = P / 2;
  const second = mid + 18;
  const col = mid - L - 18;
  heading(L, 365, tr('Run lengths'));
  heading(second, 365, tr('F-ROH by minimum length'));
  note(L, 385, tr('Number of runs in each size range (Mb)'));
  note(second, 385, tr('Each row includes all longer runs.'));
  rule(mid, 353, mid, 551, line);
  const baseline = 519;
  const step = col / model.bins.length;
  for (let n = 0; n < 3; n += 1) {
    rule(
      L,
      baseline - n * 47,
      L + col,
      baseline - n * 47,
      n > 0 ? line : muted,
      n > 0 ? 0.4 : 0.7,
    );
  }

  model.bins.forEach((b, j) => {
    const x = L + step * (j + 0.5);
    const h = (b.count * 94) / model.maxBin;
    rect(x - 11, baseline - h, 22, h, accent);
    txt(
      x,
      baseline - h - 7,
      b.measured ? decimal(b.count) : '—',
      String(b.count).length > 4 ? 8 : 10,
      'b',
      b.count > 0 ? ink : muted,
      'middle',
    );
    txt(x, baseline + 16, b.label, 9, 's', muted, 'middle');
  });

  model.profile.forEach((v, i) => {
    const y = 416 + i * 23.2;
    const chosen = v.min === min;
    const color = chosen ? accent : ink;
    if (chosen) {
      rect(second - 5, y - 13, col + 10, 20, faint);
    }
    txt(second, y, `≥ ${decimal(v.min)} Mb`, 10, chosen ? 'b' : 's', color);
    const x = second + 56;
    const w = col - 101;
    rect(x, y - 7.5, w, 5, pale);
    rect(
      x,
      y - 7.5,
      (w * v.length) / model.maxProfile,
      5,
      chosen ? accent : secondary,
    );
    txt(R, y, v.share, 10.5, 'b', color, 'end');
  });
  note(
    L,
    566,
    model.direct
      ? tr(
          'HGDP scores use the same rules with each sample’s own measured chromosome spans.',
        )
      : tr(
          'Counts use the selected minimum. N/M and dashes mark lengths below the original calling threshold.',
        ),
  );
  rule(L, 589, R, 589, ink, 0.8);
  heading(L, 622, tr('Genotype breakdown'));
  txt(
    L,
    657,
    fmt(model.snps),
    model.snps > 999_999_999 ? 15 : 24,
    't',
    ink,
    'start',
    -0.6,
  );
  note(L, 677, tr('Called SNPs'));
  const bx = 252;
  const bw = R - bx;
  const sw = bw * model.homo;
  rect(bx, 639, sw, 12, accent);
  rect(bx + sw, 639, bw - sw, 12, secondary);
  txt(
    bx,
    675,
    pct(model.homo) + tr('  Homozygous'),
    10.5,
    'b',
    ink,
    'start',
    0,
    147,
  );
  txt(
    R,
    675,
    pct(model.hetero) + tr('  Heterozygous'),
    10.5,
    'b',
    ink,
    'end',
    0,
    147,
  );
  rule(L, 701, R, 701);
  label(L, 727, tr('READING THE DATA'));
  txt(
    L,
    748,
    tr(
      'Changing the minimum length changes which runs count toward F-ROH. The genotype breakdown',
    ),
    10,
    's',
    muted,
  );
  txt(
    L,
    763,
    tr(
      'uses all called SNPs. This report contains personal genetic information. Store it securely.',
    ),
    10,
    's',
    muted,
  );
  finish();

  page(2);
  if (split) {
    const end = txt(
      L - 1,
      117,
      tr('Chromosome '),
      36,
      't',
      ink,
      'start',
      -1.25,
    );
    txt(end, 117, tr('map'), 36, 'i', ink, 'start', -1.25);
  } else {
    txt(L - 1, 117, tr('Chromosome map'), 34, 't', ink, 'start', -0.45, 350);
  }
  label(R, 114, tr('MINIMUM   /   ') + minStr, accent, 'end');
  const withRuns = model.occupied;
  txt(
    L,
    145,
    tr(
      'Runs of at least {0} appear on {1} of the 22 autosomes in this sample.',
      minStr,
      withRuns,
    ),
    11,
    's',
    muted,
  );
  rect(L, 164, 12, 6, pale);
  note(L + 19, 170, tr('Chromosome length'));
  rect(175, 164, 12, 6, accent);
  note(194, 170, tr('Qualifying run'));
  note(
    R,
    170,
    model.assembly === tr('Unknown build')
      ? tr('Shared coordinate scale')
      : model.assembly + tr(' coordinates'),
    muted,
    'end',
  );
  rule(L, 188, R, 188, ink, 0.8);
  const cols = [L, 84, 389, 465, R];
  [
    'CHR',
    tr('CHROMOSOME TRACK'),
    tr('RUNS'),
    tr('TOTAL (Mb)'),
    'F-ROH',
  ].forEach((s, j) => {
    label(cols[j], 207, s, muted, j >= 2 ? 'end' : 'start');
  });
  rule(L, 216, R, 216);
  const dx = 256 / model.maxChromosome;
  const rowHeight = 23;
  const base = 233;
  const bottom = base + (model.rows.length - 1) * rowHeight + 8;

  model.rows.forEach((row, i) => {
    const y = base + i * rowHeight;
    txt(L + 2, y, decimal(row.chr).padStart(2, decimal(0)), 10, 'b', ink);
    const width = row.length * dx;
    rect(cols[1], y - 7.9, width, 8, pale);
    row.runs.forEach((r) => {
      rect(
        cols[1] + r.start * dx,
        y - 7.9,
        Math.min(Math.max(0.8, r.mb * dx), width - r.start * dx),
        8,
        accent,
      );
    });
    txt(cols[2], y, decimal(row.runs.length), 10, 's', ink, 'end');
    txt(cols[3], y, lengthText(row.mb), 10, 's', ink, 'end');
    txt(R, y, row.share, 10, 'b', row.runs.length > 0 ? accent : muted, 'end');
    rule(L, y + 8, R, y + 8, line, 0.43);
  });
  rule(L, bottom, R, bottom, ink, 0.8);
  rect(L, bottom + 1, W, 26, faint);
  txt(L + 2, bottom + 18, tr('All autosomes'), 11, 'b');
  [fmt(model.count), lengthText(model.total), model.score].forEach((s, j) => {
    txt(cols[j + 2], bottom + 18, s, 11, 'b', j === 2 ? accent : ink, 'end');
  });
  note(
    L,
    bottom + 48,
    tr(
      'All percentages use the same {0} Mb denominator. Totals may differ slightly due to rounding.',
      denominator,
    ),
  );
  finish();

  return bytes(`${pageTitle(section)} - ${tr('ROH at {0}', minStr)}`);
}
