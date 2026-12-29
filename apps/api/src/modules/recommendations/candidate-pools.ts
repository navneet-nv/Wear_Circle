import { SLOTS, type ParsedOccasion, type Slot } from '@wearcircle/shared';
import type { WearableItem } from '../items/item-candidates.repo.ts';
import { isRuledOut, type RuleContext } from './item-rules.ts';
import { goesWithAnything, suits } from './outfit.ts';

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

function canDress(pools: Record<Slot, WearableItem[]>, { occasionType }: RuleContext): boolean {
  const fits = (piece: WearableItem, garment: WearableItem) =>
    suits(piece.attributes.category, garment.attributes.category, occasionType);
  return pools.footwear.some(
    (shoes) =>
      pools.one_piece.some((onePiece) => fits(shoes, onePiece)) ||
      pools.top.some((top) => fits(shoes, top) && pools.bottom.some((bottom) => fits(bottom, top))),
  );
}

/** Whether a slot has nothing to offer. What needs traditional clothes to go with does not count. */
const isShort = (pools: Record<Slot, WearableItem[]>, slot: Slot): boolean =>
  !pools[slot].some(({ attributes }) => goesWithAnything(attributes.category));

/** Sorts out which clothes are worth looking at for an occasion, and what is missing. */
export function choosePools(items: WearableItem[], occasion: RuleContext): CandidatePools {
  const { formalityTarget } = occasion;
  const owned = perSlot((slot) => items.filter(({ attributes }) => attributes.slot === slot));
  const allowed = perSlot((slot) =>
    owned[slot].filter(({ attributes }) => !isRuledOut(attributes, occasion)),
  );
  const pools = perSlot((slot) =>
    allowed[slot].filter((item) => levelsOff(item, formalityTarget) === 0),
  );
  const coverage = perSlot((slot): Coverage => {
    if (pools[slot].length > 0) return 'suitable';
    return owned[slot].length > 0 ? 'unsuitable' : 'missing';
  });

  for (const slots of GIVE_WAY) {
    if (canDress(pools, occasion)) break;
    for (const slot of slots) {
      const others = allowed[slot].filter((item) => !pools[slot].includes(item));
      if (!isShort(pools, slot) || others.length === 0) continue;
      const distances = others.map((item) => levelsOff(item, formalityTarget));
      const nearest = Math.min(...distances);
      pools[slot].push(...others.filter((_, index) => distances[index] === nearest));
      coverage[slot] = 'closest';
    }
  }
  return { pools, coverage };
}
