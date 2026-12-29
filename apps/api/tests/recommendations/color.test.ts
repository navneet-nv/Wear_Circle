import type { Color } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import {
  hexToOklch,
  isOneOf,
  isNeutral,
  isStrong,
  namesColor,
  outfitColorScore,
  pairScore,
} from '../../src/modules/recommendations/color.ts';

const PALETTE = {
  black: '#1b1a1d',
  white: '#ffffff',
  grey: '#8f9199',
  navy: '#1f2a55',
  beige: '#dcc7a1',
  olive: '#6b6b3a',
  brown: '#7a4a2b',
  gold: '#cfa03a',
  red: '#cf2230',
  orange: '#ee7b22',
  yellow: '#f3c11b',
  green: '#2c8a57',
  teal: '#1f7a7a',
  'sky blue': '#7fb6e0',
  blue: '#2f6fd0',
  purple: '#7a43b6',
  pink: '#ec5a9c',
  maroon: '#6e1428',
  rust: '#a8441f',
} as const;
type Name = keyof typeof PALETTE;
const NAMES = Object.keys(PALETTE) as Name[];

const color = (name: Name, share = 1): Color => ({ name, hex: PALETTE[name], share });
const score = (...names: Name[]) =>
  outfitColorScore(names.map((name) => ({ colors: [color(name)] })));

describe('hexToOklch', () => {
  // The values that browsers use for these colours
  it.each([
    ['#ff0000', 0.628, 0.258, 29.2],
    ['#008000', 0.52, 0.177, 142.5],
    ['#0000ff', 0.452, 0.313, 264.1],
  ])('converts %s', (hex, lightness, chroma, hue) => {
    const result = hexToOklch(hex);
    expect(result.lightness).toBeCloseTo(lightness, 2);
    expect(result.chroma).toBeCloseTo(chroma, 2);
    expect(result.hue).toBeCloseTo(hue, 0);
  });

  it('finds no colour in black, grey and white', () => {
    for (const hex of ['#000000', '#808080', '#ffffff']) {
      expect(hexToOklch(hex).chroma).toBeCloseTo(0, 3);
    }
    expect(hexToOklch('#ffffff').lightness).toBeCloseTo(1, 3);
    expect(hexToOklch('#000000').lightness).toBe(0);
  });
});

describe('isNeutral', () => {
  it.each([
    ['navy blue', '#000080'],
    ['Light Denim', '#5b7fb8'],
    ['off-white', '#fff3d0'],
    ['olive green', '#6b6b3a'],
    ['gold', '#cfa03a'],
    // The shade decides when the name says nothing
    ['midnight', '#0c0c4a'],
    ['charcoal', '#36383d'],
    ['baby pink', '#f4c6d2'],
  ])('%s is neutral', (name, hex) => {
    expect(isNeutral({ name, hex })).toBe(true);
  });

  it.each([
    ['maroon', '#6e1428'],
    ['teal', '#1f7a7a'],
    ['golden yellow', '#f0b323'],
    // "tan" and "gold" only count as whole words
    ['tangerine', '#f28500'],
    ['marigold', '#eaa221'],
  ])('%s is not', (name, hex) => {
    expect(isNeutral({ name, hex })).toBe(false);
  });
});

describe('isOneOf', () => {
  it.each([
    ['navy blue', ['blue'], true],
    ['Dark Gray', ['grey'], true],
    ['black', ['red', 'black'], true],
    ['ivory', ['cream'], true],
    ['off-white', ['cream'], true],
    // Parts of words do not count
    ['coloured', ['red'], false],
    ['blue', ['navy blue'], false],
    ['black', [], false],
  ])('%s, one of %j: %s', (name, names, expected) => {
    expect(isOneOf({ name }, names)).toBe(expected);
  });
});

describe('namesColor', () => {
  it('tells colours from vague wishes', () => {
    expect(['Navy', 'light blue', 'ivory', 'gray'].every(namesColor)).toBe(true);
    expect(['light colours', 'bright', 'something nice', ''].some(namesColor)).toBe(false);
  });
});

describe('isStrong', () => {
  it('is true for colours that catch the eye only', () => {
    const strong = NAMES.filter((name) => isStrong(color(name)));
    expect(strong.toSorted()).toEqual(['blue', 'orange', 'pink', 'purple', 'red', 'yellow']);
  });
});

describe('pairScore', () => {
  it.each<[Name, Name, number]>([
    // A neutral goes with anything
    ['navy', 'white', 0.9],
    ['black', 'white', 0.9],
    ['black', 'red', 0.9],
    ['beige', 'brown', 0.9],
    ['olive', 'orange', 0.9],
    ['gold', 'maroon', 0.9],
    // One family
    ['blue', 'sky blue', 0.8],
    ['red', 'maroon', 0.8],
    ['orange', 'rust', 0.8],
    // Opposite each other
    ['blue', 'orange', 0.75],
    ['yellow', 'purple', 0.75],
    ['pink', 'green', 0.75],
    ['red', 'teal', 0.75],
    // Far apart
    ['red', 'green', 0.6],
    ['yellow', 'green', 0.6],
    ['blue', 'pink', 0.6],
    // Close, and one of them is soft
    ['maroon', 'orange', 0.6],
    // Close, and both are strong
    ['red', 'orange', 0.3],
    ['red', 'pink', 0.3],
    ['pink', 'purple', 0.3],
  ])('%s with %s is %f', (a, b, expected) => {
    expect(pairScore(color(a), color(b))).toBe(expected);
  });

  it.each<[Name, Name, number]>([
    ['red', 'pink', 0.6],
    ['pink', 'orange', 0.6],
    ['orange', 'yellow', 0.6],
    // Not everything goes, even then
    ['red', 'orange', 0.3],
    ['pink', 'purple', 0.3],
    ['blue', 'orange', 0.75],
  ])('%s with %s is %f at a wedding or festival', (a, b, expected) => {
    expect(pairScore(color(a), color(b), { isFestive: true })).toBe(expected);
    expect(pairScore(color(b), color(a), { isFestive: true })).toBe(expected);
  });

  it('does not depend on which colour comes first', () => {
    for (const a of NAMES) {
      for (const b of NAMES)
        expect(pairScore(color(a), color(b))).toBe(pairScore(color(b), color(a)));
    }
  });
});

describe('outfitColorScore', () => {
  it('likes one colour with neutrals best', () => {
    expect(score('maroon', 'beige', 'brown')).toBeCloseTo(1);
    expect(score('blue', 'white', 'black')).toBeCloseTo(1);
    // Two shades of one colour are still one colour
    expect(score('red', 'maroon', 'white')).toBeGreaterThan(score('red', 'green', 'white'));
  });

  it('likes neutrals alone, a little less', () => {
    expect(score('navy', 'white', 'brown')).toBeCloseTo(0.9);
  });

  it('dislikes three loud colours', () => {
    expect(score('red', 'orange', 'purple')).toBeLessThan(0.4);
    expect(score('pink', 'yellow', 'blue')).toBeLessThan(0.5);
    // The same number of colours without the shouting is not punished
    expect(score('maroon', 'teal', 'green')).toBeGreaterThanOrEqual(0.6);
  });

  it('gives no bonus and no penalty for one colour from head to toe', () => {
    expect(score('red', 'red', 'red')).toBeCloseTo(0.8);
  });

  it('ranks outfits the way people would', () => {
    const outfits = [
      score('blue', 'white', 'brown'),
      score('red', 'green', 'gold'),
      score('red', 'orange', 'gold'),
      score('red', 'orange', 'pink'),
    ];
    expect(outfits).toEqual(outfits.toSorted((a, b) => b - a));
    expect(new Set(outfits).size).toBe(outfits.length);
  });

  it('looks at the main colour of each item only', () => {
    const white = { colors: [color('white')] };
    const plain = { colors: [color('red')] };
    const withBorder = { colors: [color('red', 0.8), color('orange', 0.2)] };
    expect(outfitColorScore([withBorder, white])).toBeCloseTo(outfitColorScore([plain, white]));
  });

  it('counts an item less when its main colour covers only a part of it', () => {
    const outfit = (share: number) =>
      outfitColorScore([
        { colors: [color('red')] },
        { colors: [color('green')] },
        { colors: [color('orange', share)] },
      ]);
    // Orange is what does not fit here
    expect(outfit(0.4)).toBeGreaterThan(outfit(1));
  });

  it('gives the same score in any order, always from 0 to 1', () => {
    const problems: string[] = [];
    // Collected and checked once: a separate expect for each outfit takes seconds
    NAMES.forEach((a, i) => {
      NAMES.slice(i).forEach((b, j) => {
        for (const c of NAMES.slice(i + j)) {
          const result = score(a, b, c, 'orange');
          const reordered = [
            score('orange', c, a, b),
            score(b, 'orange', a, c),
            score(c, b, a, 'orange'),
          ];
          const isSame = reordered.every((other) => Math.abs(other - result) < 1e-10);
          if (!isSame || result < 0 || result > 1) problems.push(`${a}, ${b}, ${c}: ${result}`);
        }
      });
    });
    expect(problems).toEqual([]);
  });

  it('has an answer for outfits with nothing to compare', () => {
    expect(outfitColorScore([])).toBe(0.9);
    expect(outfitColorScore([{ colors: [color('red', 0)] }, { colors: [color('red', 0)] }])).toBe(
      0.9,
    );
  });
});
