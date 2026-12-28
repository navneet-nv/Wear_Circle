import {
  CATEGORIES,
  ItemAttributesSchema,
  SLOTS,
  type Category,
  type ItemAttributes,
  type ParsedOccasion,
  type Slot,
} from '@wearwise/shared';
import { perSlot } from '../../src/modules/recommendations/candidate-pools.ts';
import type { Outfit } from '../../src/modules/recommendations/outfit.ts';
import type { CandidateItem, Candidates } from '../../src/modules/recommendations/retrieval.ts';
import type { ScoreContext } from '../../src/modules/recommendations/scorer.ts';

export const NOW = new Date('2026-12-29T06:00:00Z');
export const noHistory: ScoreContext = {
  now: NOW,
  wornToSameOccasion: new Set(),
  pairRatings: new Map(),
};

export const occasion = (change: Partial<ParsedOccasion> = {}): ParsedOccasion => ({
  occasionType: 'party',
  formalityTarget: { min: 3, max: 4 },
  setting: 'unknown',
  timeOfDay: 'unknown',
  season: 'all',
  audience: 'friends',
  preferColors: [],
  avoidColors: [],
  comfortPriority: 'medium',
  summary: 'A party with friends.',
  ...change,
});

const HEX = {
  white: '#ffffff',
  black: '#1b1a1d',
  navy: '#1f2a55',
  red: '#cf2230',
  orange: '#ee7b22',
  yellow: '#f3c11b',
  green: '#2c8a57',
  pink: '#ec5a9c',
  maroon: '#6e1428',
} as const;
export type ColorName = keyof typeof HEX;

const slotOf = (category: Category): Slot => {
  const slot = SLOTS.find((name) => (CATEGORIES[name] as readonly Category[]).includes(category));
  if (!slot) throw new Error(`no slot has the category ${category}`);
  return slot;
};

type Change = Partial<Omit<ItemAttributes, 'category' | 'slot' | 'colors'>> & {
  id?: string;
  color?: ColorName;
  similarity?: number | null;
  lastWornAt?: Date;
};

/** A piece of clothing that fits a party. White, solid and light unless told otherwise. */
export function piece(category: Category, change: Change = {}): CandidateItem {
  const { id = category, color = 'white', similarity = null, lastWornAt, ...attributes } = change;
  return {
    id,
    similarity,
    stats: { wearCount: lastWornAt ? 1 : 0, ...(lastWornAt && { lastWornAt }) },
    attributes: ItemAttributesSchema.parse({
      name: id,
      slot: slotOf(category),
      category,
      colors: [{ name: color, hex: HEX[color], share: 1 }],
      pattern: 'solid',
      formality: 3,
      warmth: 2,
      seasons: ['all'],
      occasions: ['party'],
      styleTags: [],
      description: `A ${category}.`,
      ...attributes,
    }),
  };
}

/** An outfit from its pieces. A one-piece among them makes it a one-piece outfit. */
export function outfit(...pieces: CandidateItem[]): Outfit {
  const inSlots = (slots: Slot[]) =>
    pieces.filter(({ attributes }) => slots.includes(attributes.slot));
  return {
    template: inSlots(['one_piece']).length > 0 ? 'one_piece' : 'separates',
    core: inSlots(['top', 'bottom', 'one_piece', 'footwear']),
    layer: inSlots(['outerwear'])[0] ?? null,
    accessories: inSlots(['accessory']),
  };
}

export const wardrobe = (...pieces: CandidateItem[]): Pick<Candidates, 'items'> => ({
  items: perSlot((slot) => pieces.filter(({ attributes }) => attributes.slot === slot)),
});

/** The names of everything in an outfit, for short assertions. */
export const wearing = ({ core, layer, accessories }: Outfit): string[] =>
  [...core, ...(layer ? [layer] : []), ...accessories].map(({ id }) => id);
