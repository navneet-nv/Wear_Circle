import type { Color, ItemAttributes } from '@wearcircle/shared';
import { mentions, normalise } from './keywords.ts';

type NamedColor = Pick<Color, 'name' | 'hex'>;
type Oklch = { lightness: number; chroma: number; hue: number };

// Chroma is how colourful a shade is: grey has 0, pure red 0.26
const NEUTRAL_CHROMA = 0.065;
const STRONG_CHROMA = 0.15;
const NEARLY_BLACK = 0.3;

// Distances on the colour wheel, in degrees
const SAME_FAMILY = 25;
const NEIGHBOURS = 60;
const OPPOSITE = 140;

const WITH_NEUTRAL = 0.9;
const WITHIN_FAMILY = 0.8;
const OPPOSITES = 0.75;
const FAR_APART = 0.6;
const CLASH = 0.3;

const STRONG_COLORS_ALLOWED = 2;
const TOO_MANY_PENALTY = 0.2;
const HERO_BONUS = 0.1;

/**
 * Colours that people treat as neutral although the numbers do not: navy is as colourful as teal.
 * Gold and silver are here because they go with everything in Indian festive wear.
 */
const NEUTRAL_NAMES = [
  'black',
  'white',
  'grey',
  'gray',
  'navy',
  'beige',
  'cream',
  'khaki',
  'denim',
  'olive',
  'brown',
  'tan',
  'gold',
  'golden',
  'silver',
];

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/**
 * OKLCH, the colour space of CSS, because its hues match what people see. In the older CIE LCH, sky
 * blue and blue are nearly different families. Formula: https://bottosson.github.io/posts/oklab/
 */
export function hexToOklch(hex: string): Oklch {
  const channel = (start: number) => toLinear(parseInt(hex.slice(start, start + 2), 16) / 255);
  const [red, green, blue] = [channel(1), channel(3), channel(5)];

  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);

  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, b),
    hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  };
}

/** Whether a colour goes with everything. The name decides first, then the shade. */
export function isNeutral({ name, hex }: NamedColor): boolean {
  const words = normalise(name);
  // "Golden yellow" is a yellow
  if (mentions(words, NEUTRAL_NAMES) && !mentions(words, ['yellow'])) return true;
  const { lightness, chroma } = hexToOklch(hex);
  return chroma < NEUTRAL_CHROMA || lightness < NEARLY_BLACK;
}

/** Names that people use for the same colour. */
const SAME_NAME: Record<string, string> = { gray: 'grey', ivory: 'white', cream: 'white' };

const colorWords = (text: string) =>
  normalise(text).replace(/gray|ivory|cream/g, (word) => SAME_NAME[word] ?? word);

/** Whether a colour goes by one of these names. "Blue" also covers "navy blue". */
export function isOneOf({ name }: Pick<Color, 'name'>, names: string[]): boolean {
  return mentions(
    colorWords(name),
    names.map((wanted) => colorWords(wanted).trim()),
  );
}

const COLOR_NAMES = [
  ...NEUTRAL_NAMES,
  'red',
  'maroon',
  'pink',
  'peach',
  'orange',
  'rust',
  'yellow',
  'mustard',
  'green',
  'mint',
  'teal',
  'turquoise',
  'blue',
  'purple',
  'lavender',
];

/** Whether a text names a colour. The AI sometimes writes "light colours", which matches nothing. */
export const namesColor = (text: string): boolean => mentions(colorWords(text), COLOR_NAMES);

/** Whether a colour catches the eye: red does, maroon does not. */
export function isStrong(color: NamedColor): boolean {
  return !isNeutral(color) && hexToOklch(color.hex).chroma >= STRONG_CHROMA;
}

/** How far apart two hues are on the colour wheel: 0 to 180 degrees. */
function hueDistance(a: number, b: number): number {
  const distance = Math.abs(a - b);
  return Math.min(distance, 360 - distance);
}

type Family = 'pink' | 'red' | 'orange' | 'yellow' | 'other';

function familyOf(hue: number): Family {
  if (hue >= 340 || hue < 15) return 'pink';
  if (hue < 40) return 'red';
  if (hue < 75) return 'orange';
  return hue < 110 ? 'yellow' : 'other';
}

/** Combinations that are at home at a haldi, a mehndi or on Diwali, though they clash elsewhere. */
function isFestivePair(a: number, b: number): boolean {
  const families = [familyOf(a), familyOf(b)];
  const has = (family: Family) => families.includes(family);
  return (has('pink') && (has('red') || has('orange'))) || (has('orange') && has('yellow'));
}

type Mood = { isFestive?: boolean };

/** How well two colours go together, from 0 to 1. */
export function pairScore(a: NamedColor, b: NamedColor, { isFestive = false }: Mood = {}): number {
  if (isNeutral(a) || isNeutral(b)) return WITH_NEUTRAL;
  const [first, second] = [hexToOklch(a.hex), hexToOklch(b.hex)];
  const distance = hueDistance(first.hue, second.hue);
  if (distance < SAME_FAMILY) return WITHIN_FAMILY;
  if (distance >= OPPOSITE) return OPPOSITES;
  const areStrong = Math.min(first.chroma, second.chroma) >= STRONG_CHROMA;
  if (distance >= NEIGHBOURS || !areStrong) return FAR_APART;
  return isFestive && isFestivePair(first.hue, second.hue) ? FAR_APART : CLASH;
}

/** Shades of one colour count once, so a red kurta with red juttis has a single colour. */
function countFamilies(colors: Oklch[]): number {
  // Sorted, so that the order of the items makes no difference
  const hues = colors.map(({ hue }) => hue).toSorted((a, b) => a - b);
  const families: number[] = [];
  for (const hue of hues) {
    if (families.every((family) => hueDistance(family, hue) >= SAME_FAMILY)) families.push(hue);
  }
  return families.length;
}

/**
 * How well the colours of an outfit go together, from 0 to 1. Each item counts by its main colour,
 * and counts less when that colour covers only a part of it.
 */
export function outfitColorScore(items: Pick<ItemAttributes, 'colors'>[], mood: Mood = {}): number {
  const mainColors = items.flatMap(({ colors }) => colors.slice(0, 1));

  let total = 0;
  let weights = 0;
  mainColors.forEach((color, index) => {
    for (const other of mainColors.slice(index + 1)) {
      const weight = color.share * other.share;
      total += weight * pairScore(color, other, mood);
      weights += weight;
    }
  });
  const average = weights > 0 ? total / weights : WITH_NEUTRAL;

  const colorful = mainColors.filter((color) => !isNeutral(color));
  const shades = colorful.map(({ hex }) => hexToOklch(hex));
  const strong = shades.filter(({ chroma }) => chroma >= STRONG_CHROMA);
  const tooMany = Math.max(0, countFamilies(strong) - STRONG_COLORS_ALLOWED);
  const hasHero = countFamilies(shades) === 1 && colorful.length < mainColors.length;

  const score = average - tooMany * TOO_MANY_PENALTY + (hasHero ? HERO_BONUS : 0);
  return Math.min(1, Math.max(0, score));
}
