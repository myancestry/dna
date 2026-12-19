import { locale, tr } from '../../i18n/locale';
import fonts from './fonts.json';
import { shape, unicodeText } from './script';

export type Anchor = 'start' | 'middle' | 'end';

type Face = keyof typeof fonts;

export const width = 595.28;
export const height = 841.89;

const num = (x: number): string => String(Math.round(x * 1_000) / 1_000);

const rgb = (color: string): string =>
  [0, 2, 4]
    .map((index) =>
      num(Number.parseInt(color.slice(index, index + 2), 16) / 255),
    )
    .join(' ');

const stream = (data: string, extra = ''): string =>
  `<< /Length ${data.length} ${extra} >>\nstream\n${data}\nendstream`;

interface Pdf {
  txt(
    x: number,
    y: number,
    value: string | number,
    size: number,
    face?: Face,
    color?: string,
    anchor?: Anchor,
    spacing?: number,
    limit?: number,
  ): number;
  rule(
    x: number,
    y: number,
    right: number,
    bottom?: number,
    color?: string,
    weight?: number,
  ): void;
  rect(x: number, y: number, w: number, h: number, color: string): void;
  finish(): void;
  bytes(title: string): Uint8Array<ArrayBuffer>;
}

export function createPdf(ink: string, line: string): Pdf {
  const parts: string[] = [];
  const pages: string[] = [];
  const images: string[] = [];

  function txt(
    x: number,
    y: number,
    value: string | number,
    size: number,
    face: Face = 's',
    color = ink,
    anchor: Anchor = 'start',
    spacing = 0,
    limit = anchor === 'end' ? x - 40 : width - 40 - x,
  ): number {
    const font = fonts[face];
    const unicode: Record<string, number> = font.uni;
    const source = String(value).replaceAll(/\s/g, ' ');

    const align = (length: number): number => {
      if (anchor === 'end') {
        return x - length;
      }

      if (anchor === 'middle') {
        return x - length / 2;
      }

      return x;
    };

    if (Array.from(source).some((char) => !Object.hasOwn(unicode, char))) {
      const image = shape(source, size, face === 'b', limit);
      const left = align(image.length);
      const name = `/Im${images.length}`;

      images.push(
        stream(
          image.binary,
          [
            '/Type /XObject /Subtype /Image',
            `/Width ${image.width} /Height ${image.height}`,
            '/ImageMask true /BitsPerComponent 1 /Decode [1 0]',
          ].join(' '),
        ),
      );

      parts.push(
        [
          `q ${rgb(color)} rg`,
          `${num(image.w)} 0 0 ${num(image.h)}`,
          `${num(left - 2)} ${num(height - y + image.top - image.h)}`,
          `cm ${name} Do Q`,
        ].join(' '),
        [
          `/Span << /ActualText ${unicodeText(source)} >> BDC`,
          `q BT /s ${num(size)} Tf 3 Tr`,
          `${num(left)} ${num(height - y)} Td`,
          `<${fonts.s.uni.x.toString(16)}> Tj ET Q EMC`,
        ].join(' '),
      );

      return left + image.length;
    }

    const codes = Array.from(source, (char) => unicode[char]);
    const natural =
      (codes.reduce((sum, code) => sum + font.widths[code], 0) * size) / 1_000 +
      Math.max(0, codes.length - 1) * spacing;

    const length = Math.min(limit, natural);
    const left = align(length);
    const scale = natural > limit ? limit / natural : 1;
    const text = codes
      .map((code) => code.toString(16).padStart(2, '0'))
      .join('');

    parts.push(
      [
        `BT /${face} ${num(size * scale)} Tf`,
        `${num(spacing * scale)} Tc ${rgb(color)} rg`,
        `${num(left)} ${num(height - y)} Td`,
        `<${text}> Tj ET`,
      ].join(' '),
    );

    return left + length;
  }

  function rule(
    x: number,
    y: number,
    right: number,
    bottom = y,
    color = line,
    weight = 0.65,
  ): void {
    parts.push(
      [
        `${rgb(color)} RG ${num(weight)} w`,
        `${num(x)} ${num(height - y)} m`,
        `${num(right)} ${num(height - bottom)} l S`,
      ].join(' '),
    );
  }

  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
  ): void {
    if (w > 0 && h > 0) {
      parts.push(
        `${rgb(color)} rg ${[x, height - y - h, w, h].map(num).join(' ')} re f`,
      );
    }
  }

  function finish(): void {
    pages.push(parts.join('\n'));
    parts.length = 0;
  }

  return {
    txt,
    rule,
    rect,
    finish,
    bytes: (title: string): Uint8Array<ArrayBuffer> =>
      encode(pages, title, images),
  };
}

function encode(
  pages: readonly string[],
  title: string,
  images: readonly string[],
): Uint8Array<ArrayBuffer> {
  const objects = [
    [
      '<< /Type /Catalog /Pages 2 0 R',
      `/Lang (${locale.current.language})`,
      '/PageLayout /OneColumn >>',
    ].join(' '),
    '',
  ];

  const add = (body: string): string => `${objects.push(body)} 0 R`;

  const resources = Object.entries(fonts)
    .map(([key, font]) => {
      const file = add(
        stream(atob(font.file), `/Filter /FlateDecode /Length1 ${font.size}`),
      );

      const map = add(stream(font.cmap));

      const descriptor = add(
        [
          `<< /Type /FontDescriptor /FontName ${font.font}`,
          `/Ascent ${font.asc} /Descent ${font.dsc}`,
          `/CapHeight ${font.cap} /Flags 4`,
          `/FontBBox [${font.bbox.join(' ')}]`,
          `/ItalicAngle ${font.ang} /StemV 87 /FontFile2 ${file} >>`,
        ].join(' '),
      );

      const face = add(
        [
          '<< /Type /Font /Subtype /TrueType',
          `/BaseFont ${font.font}`,
          `/FirstChar 0 /LastChar ${font.widths.length - 1}`,
          `/Widths [${font.widths.join(' ')}]`,
          `/FontDescriptor ${descriptor} /ToUnicode ${map} >>`,
        ].join(' '),
      );

      return `/${key} ${face}`;
    })
    .join(' ');

  const masks = images
    .map((image, index) => `/Im${index} ${add(image)}`)
    .join(' ');

  const refs = pages.map((page) => {
    const data = add(stream(page));

    return add(
      [
        '<< /Type /Page /Parent 2 0 R',
        `/MediaBox [0 0 ${width} ${height}]`,
        `/Resources << /Font << ${resources} >>`,
        `/XObject << ${masks} >> >> /Contents ${data} >>`,
      ].join(' '),
    );
  });

  objects[1] = [
    `<< /Type /Pages /Count ${pages.length}`,
    `/Kids [${refs.join(' ')}] >>`,
  ].join(' ');

  const metadata = (value: string): string =>
    /^[\x20-\x7E]+$/.test(value)
      ? `(${value.replace(/[()\\]/g, '\\$&')})`
      : unicodeText(value);

  const info = add(
    [
      `<< /Title ${metadata(title)} /Author (FreeDNA)`,
      `/Subject ${metadata(tr('Shared Ancestry'))} >>`,
    ].join(' '),
  );

  let pdf = '%PDF-1.5\n%\xE2\xE3\xCF\xD3\n';
  let offsets = '0000000000 65535 f \n';

  objects.forEach((body, index) => {
    offsets += `${String(pdf.length).padStart(10, '0')} 00000 n \n`;
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const size = objects.length + 1;

  pdf += [
    `xref\n0 ${size}\n`,
    `${offsets}trailer\n`,
    `<< /Size ${size} /Root 1 0 R /Info ${info} >>\n`,
    `startxref\n${pdf.length}\n%%EOF\n`,
  ].join('');

  return Uint8Array.from(pdf, (char) => char.charCodeAt(0));
}
