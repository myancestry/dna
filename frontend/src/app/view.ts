export type Size = 'wide' | 'pair' | 'one';
export type View = 'score' | 'hist' | 'stats' | 'map' | 'compare';
export type Tab = { value: View; icon: string; label: string };
const summary: Tab = { value: 'score', icon: 'summary', label: 'Summary' };
const compare: Tab = { value: 'compare', icon: 'globe', label: 'Compare' };
export const tabs: Record<Size, Tab[]> = {
  wide: [],
  pair: [summary, { value: 'map', icon: 'genome', label: 'Genome' }, compare],
  one: [
    summary,
    { value: 'hist', icon: 'chart', label: 'ROH' },
    { value: 'stats', icon: 'dna', label: 'SNPs' },
    { value: 'map', icon: 'genome', label: 'Map' },
    compare,
  ],
};

export function fitViewport(
  w: number,
  h: number,
): {
  land: boolean;
  size: Size;
  scale: number;
  width: number;
  height: number;
} {
  const land = h < 550 && w >= 500 && w > h;
  const size: Size =
    w >= 1080 && h >= 650 ? 'wide' : w >= 735 && h >= 550 ? 'pair' : 'one';
  const scale = land
    ? Math.min(1, w / 530, h / 300)
    : Math.min(1, w / 320, h / 465);
  return {
    size,
    land,
    scale,
    width: Math.floor(w / scale),
    height: Math.floor(h / scale),
  };
}
