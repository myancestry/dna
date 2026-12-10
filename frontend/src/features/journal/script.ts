import { direction } from '../../i18n/languages';
import { locale } from '../../i18n/locale';

export function unicodeText(value: string) {
  return (
    '<FEFF' +
    value
      .split('')
      .map(unit => unit.charCodeAt(0).toString(16).padStart(4, '0'))
      .join('') +
    '>'
  );
}

export function shape(text: string, size: number, bold: boolean, limit: number) {
  const scale = 5;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw Error('Canvas unavailable');
  }
  const font = `${(bold ? 'bold ' : '') + size * scale}px sans-serif`;
  context.font = font;
  const length = Math.min(limit, context.measureText(text).width / scale);
  const top = size * 1.4;
  canvas.width = Math.ceil((length + 4) * scale);
  canvas.height = Math.ceil(size * 2.1 * scale);
  context.font = font;
  context.direction = direction(locale.current.language);
  context.textAlign = 'left';
  context.fillText(text, 2 * scale, top * scale, length * scale);
  const { width, height, data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const stride = Math.ceil(width / 8);
  const mask = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= 105) {
        mask[y * stride + (x >> 3)] |= 128 >> (x % 8);
      }
    }
  }
  let binary = '';
  for (let i = 0; i < mask.length; i += 8192) {
    binary += String.fromCharCode(...mask.subarray(i, i + 8192));
  }
  return { binary, width, height, length, top, w: width / scale, h: height / scale };
}
