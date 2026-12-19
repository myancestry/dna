import { direction } from '../../i18n/languages';
import { locale } from '../../i18n/locale';

export function unicodeText(value: string): string {
  return (
    '<FEFF' +
    value
      .split('')
      .map((unit) => unit.charCodeAt(0).toString(16).padStart(4, '0'))
      .join('') +
    '>'
  );
}

export function shape(
  text: string,
  size: number,
  bold: boolean,
  limit: number,
): {
  binary: string;
  width: number;
  height: number;
  length: number;
  top: number;
  w: number;
  h: number;
} {
  const scale = 5;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (!context) {
    throw new Error('Canvas unavailable');
  }

  const font = `${bold ? 'bold ' : ''}${size * scale}px sans-serif`;

  context.font = font;

  const dir = direction(locale.current.language);
  // Keep a measurement and its Latin unit in reading order inside RTL text.
  const display =
    dir === 'rtl'
      ? text.replace(/\d[\d.,]* (?:Mb|kb|bp)\b/g, '\u2066$&\u2069')
      : text;
  context.direction = dir;
  const length = Math.min(limit, context.measureText(display).width / scale);
  const top = size * 1.4;

  canvas.width = Math.ceil((length + 4) * scale);
  canvas.height = Math.ceil(size * 2.1 * scale);

  context.font = font;
  context.direction = dir;
  context.textAlign = 'left';
  context.fillText(display, 2 * scale, top * scale, length * scale);

  const { width, height, data } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  );

  const stride = Math.ceil(width / 8);
  const mask = new Uint8Array(stride * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] >= 105) {
        mask[y * stride + (x >> 3)] |= 128 >> (x % 8);
      }
    }
  }

  let binary = '';

  for (let i = 0; i < mask.length; i += 8_192) {
    binary += String.fromCharCode(...mask.subarray(i, i + 8_192));
  }

  return {
    binary,
    width,
    height,
    length,
    top,
    w: width / scale,
    h: height / scale,
  };
}
