import { SLOTS, type ParsedOccasion, type Slot } from '@wearwise/shared';
import type { WearableItem } from '../items/item-candidates.repo.ts';
import { isAvoided } from './color.ts';

/**
 * What the wardrobe has for a slot:
 * - suitable: items that fit the occasion
 * - closest: nothing fits, but an outfit needs something, so these are the best there is
 * - unsuitable: there are items, but none that fits, and outfits work without them
 * - missing: the user owns nothing like it
 */
export type Coverage = 'suitable' | 'closest' | 'unsuitable' | 'missing';

export type CandidatePools = {
  pools: Record<Slot, WearableItem[]>;
  coverage: Record<Slot, Coverage>;
};

// One level above or below the target still looks right
const TOLERANCE = 1;
// Unfitting shoes spoil an outfit less than unfitting clothes, so they are the first to give way
const GIVE_WAY: Slot[][] = [['footwear'], ['top', 'bottom', 'one_piece']];

export function perSlot<T>(value: (slot: Slot) => T): Record<Slot, T> {
  return Object.fromEntries(SLOTS.map((slot) => [slot, value(slot)])) as Record<Slot, T>;
}

/** How many levels too casual or too formal an item is. 0 when it fits. */
function levelsOff(
  { attributes: { slot, formality } }: WearableItem,
  { min, max }: ParsedOccasion['formalityTarget'],
): number {
  // A watch or a dupatta follows the outfit, not the dress code
  if (slot === 'accessory') return 0;
  return Math.max(0, min - TOLERANCE - formality, formality - max - TOLERANCE);
}

function canDress(pools: Record<Slot, WearableItem[]>): boolean {
  const has = (slot: Slot) => pools[slot].length > 0;
  return has('footwear') && (has('one_piece') || (has('top') && has('bottom')));
}

/** Sorts out which clothes are worth looking at for an occasion, and what is missing. */
export function choosePools(
  items: WearableItem[],
  { formalityTarget, avoidColors }: Pick<ParsedOccasion, 'formalityTarget' | 'avoidColors'>,
): CandidatePools {
  const owned = perSlot((slot) => items.filter(({ attributes }) => attributes.slot === slot));
  const allowed = perSlot((slot) =>
    owned[slot].filter(({ attributes: { colors } }) => {
      const [main] = colors;
      return !main || !isAvoided(main, avoidColors);
    }),
  );
  const pools = perSlot((slot) =>
    allowed[slot].filter((item) => levelsOff(item, formalityTarget) === 0),
  );
  const coverage = perSlot((slot): Coverage => {
    if (pools[slot].length > 0) return 'suitable';
    return owned[slot].length > 0 ? 'unsuitable' : 'missing';
  });

  for (const slots of GIVE_WAY) {
    if (canDress(pools)) break;
    for (const slot of slots) {
      if (pools[slot].length > 0 || allowed[slot].length === 0) continue;
      const distances = allowed[slot].map((item) => levelsOff(item, formalityTarget));
      const nearest = Math.min(...distances);
      pools[slot] = allowed[slot].filter((_, index) => distances[index] === nearest);
      coverage[slot] = 'closest';
    }
  }
  return { pools, coverage };
}
