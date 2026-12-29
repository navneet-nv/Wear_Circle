import type { Color } from '@wearcircle/shared';

/** The names are what the AI calls these colours; the filter matches whole words in them. */
export const COLORS = [
  { name: 'black', hex: '#1b1a1d' },
  { name: 'white', hex: '#ffffff' },
  { name: 'grey', hex: '#8f9199' },
  { name: 'navy', hex: '#1f2a55' },
  { name: 'blue', hex: '#2f6fd0' },
  { name: 'green', hex: '#2c8a57' },
  { name: 'yellow', hex: '#f3c11b' },
  { name: 'orange', hex: '#ee7b22' },
  { name: 'red', hex: '#cf2230' },
  { name: 'maroon', hex: '#6e1428' },
  { name: 'pink', hex: '#ec5a9c' },
  { name: 'purple', hex: '#7a43b6' },
  { name: 'brown', hex: '#7a4a2b' },
  { name: 'beige', hex: '#dcc7a1' },
  { name: 'gold', hex: '#cfa03a' },
];

export const MAX_COLORS = 5;
const NEW_COLOR_SHARE = 0.15;

/**
 * People put colours in an order, main colour first; the outfit scorer needs how much of the item
 * each one covers. This keeps the shares falling in that order, adding up to 1.
 */
function shareByPosition(colors: Color[]): Color[] {
  const shares = colors.map(({ share }) => share).toSorted((a, b) => b - a);
  const total = shares.reduce((sum, share) => sum + share, 0) || 1;
  return colors.map((color, index) => ({
    ...color,
    share: Math.round(((shares[index] ?? 0) / total) * 100) / 100,
  }));
}

export function addColor(colors: Color[], { name, hex }: Pick<Color, 'name' | 'hex'>): Color[] {
  return shareByPosition([...colors, { name, hex, share: NEW_COLOR_SHARE }]);
}

export function removeColor(colors: Color[], index: number): Color[] {
  return shareByPosition(colors.toSpliced(index, 1));
}

export function makeMainColor(colors: Color[], index: number): Color[] {
  const main = colors[index];
  if (!main) return colors;
  return shareByPosition([main, ...colors.toSpliced(index, 1)]);
}
