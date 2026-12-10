import { locale, tr } from '../../i18n/locale';
import fonts from './fonts.json';
import { shape, unicodeText } from './script';

export type Anchor = 'start' | 'middle' | 'end';
type Face = keyof typeof fonts;
export const width = 595.28,
  height = 841.89;
const num = (x: number) => String(Math.round(x * 1000) / 1000);
const rgb = (color: string) => [0, 2, 4].map(i => num(parseInt(color.slice(i, i + 2), 16) / 255)).join(' ');
const stream = (data: string, extra = '') =>
  `<< /Length ${data.length} ${extra} >>\nstream\n${data}\nendstream`;

export function createPdf(ink: string, line: string) {
  const parts: string[] = [],
    pages: string[] = [],
    images: string[] = [];
  function txt(
    x: number,
    y: number,
    value: string | number,
    size: number,
    face: Face = 's',
    color = ink,
    anchor: Anchor = 'start',
    spacing = 0,
    limit = anchor === 'end' ? x - 40 : width - 40 - x
  ) {
    const font = fonts[face],
      unicode: Record<string, number> = font.uni;
    const source = String(value).replaceAll(/\s/g, ' ');
    const align = (length: number) => x - (anchor === 'end' ? length : anchor === 'middle' ? length / 2 : 0);
    if (Array.from(source).some(c => !Object.hasOwn(unicode, c))) {
      const image = shape(source, size, face === 'b', limit);
      const left = align(image.length);
      const name = `/Im${images.length}`;
      images.push(
        stream(
          image.binary,
          `/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ImageMask true /BitsPerComponent 1 /Decode [1 0]`
        )
      );
      parts.push(
        `q ${rgb(color)} rg ${num(image.w)} 0 0 ${num(image.h)} ${num(left - 2)} ${num(height - y + image.top - image.h)} cm ${name} Do Q`,
        `/Span << /ActualText ${unicodeText(source)} >> BDC q BT /s ${num(size)} Tf 3 Tr ${num(left)} ${num(height - y)} Td <${fonts.s.uni.x.toString(16)}> Tj ET Q EMC`
      );
      return left + image.length;
    }
    const codes = Array.from(source, c => unicode[c]);
    const natural =
      (codes.reduce((sum, code) => sum + font.widths[code], 0) * size) / 1000 +
      Math.max(0, codes.length - 1) * spacing;
    const length = Math.min(limit, natural);
    const left = align(length);
    const scale = natural > limit ? limit / natural : 1;
    const text = codes.map(n => n.toString(16).padStart(2, '0')).join('');
    parts.push(
      `BT /${face} ${num(size * scale)} Tf ${num(spacing * scale)} Tc ${rgb(color)} rg ${num(left)} ${num(height - y)} Td <${text}> Tj ET`
    );
    return left + length;
  }
  function rule(x: number, y: number, right: number, bottom = y, color = line, weight = 0.65) {
    parts.push(
      `${rgb(color)} RG ${num(weight)} w ${num(x)} ${num(height - y)} m ${num(right)} ${num(height - bottom)} l S`
    );
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    if (w > 0 && h > 0) {
      parts.push(`${rgb(color)} rg ${[x, height - y - h, w, h].map(num).join(' ')} re f`);
    }
  }
  function finish() {
    pages.push(parts.join('\n'));
    parts.length = 0;
  }
  return { txt, rule, rect, finish, bytes: (title: string) => encode(pages, title, images) };
}

function encode(pages: readonly string[], title: string, images: readonly string[]) {
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R /Lang (${locale.current.language}) /PageLayout /OneColumn >>`,
    ''
  ];
  const add = (body: string) => `${objects.push(body)} 0 R`;
  const resources = Object.entries(fonts)
    .map(([key, f]) => {
      const file = add(stream(atob(f.file), `/Filter /FlateDecode /Length1 ${f.size}`));
      const map = add(stream(f.cmap));
      const descriptor = add(
        `<< /Type /FontDescriptor /FontName ${f.font} /Ascent ${f.asc} /Descent ${f.dsc} /CapHeight ${f.cap} /Flags 4 /FontBBox [${f.bbox.join(' ')}] /ItalicAngle ${f.ang} /StemV 87 /FontFile2 ${file} >>`
      );
      const face = add(
        `<< /Type /Font /Subtype /TrueType /BaseFont ${f.font} /FirstChar 0 /LastChar ${f.widths.length - 1} /Widths [${f.widths.join(' ')}] /FontDescriptor ${descriptor} /ToUnicode ${map} >>`
      );
      return `/${key} ${face}`;
    })
    .join(' ');
  const masks = images.map((image, i) => `/Im${i} ${add(image)}`).join(' ');
  const refs = pages.map(page => {
    const data = add(stream(page));
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << ${resources} >> /XObject << ${masks} >> >> /Contents ${data} >>`
    );
  });
  objects[1] = `<< /Type /Pages /Count ${pages.length} /Kids [${refs.join(' ')}] >>`;
  const metadata = (value: string) =>
    /^[\x20-\x7E]+$/.test(value) ? `(${value.replace(/[()\\]/g, '\\$&')})` : unicodeText(value);
  const info = add(
    `<< /Title ${metadata(title)} /Author (MyDNA) /Subject ${metadata(tr('Runs of homozygosity'))} >>`
  );
  let pdf = '%PDF-1.5\n%\xE2\xE3\xCF\xD3\n',
    offsets = '0000000000 65535 f \n';
  objects.forEach((body, index) => {
    offsets += `${String(pdf.length).padStart(10, '0')} 00000 n \n`;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const size = objects.length + 1;
  pdf += `xref\n0 ${size}\n${offsets}trailer\n<< /Size ${size} /Root 1 0 R /Info ${info} >>\nstartxref\n${pdf.length}\n%%EOF\n`;
  return Uint8Array.from(pdf, c => c.charCodeAt(0));
}
