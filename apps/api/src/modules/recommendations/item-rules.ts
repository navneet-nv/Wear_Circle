import type { Category, ItemAttributes, ParsedOccasion, Season, Slot } from '@wearwise/shared';
import { isOneOf, isStrong } from './color.ts';

const NEVER_FORMAL: Category[] = ['shorts', 'track_pants', 'slippers', 'sports_shoes'];
const FORMAL = 4;
const HOT_SEASONS: Season[] = ['summer', 'monsoon'];
const WINTER_WEAR = 4;
// Boots and bags are not what makes people sweat
const NOT_CLOTHES: Slot[] = ['footwear', 'accessory'];

export type RuleContext = Pick<
  ParsedOccasion,
  'occasionType' | 'formalityTarget' | 'avoidColors' | 'season'
>;

/**
 * Clothes that are wrong for an occasion whatever else speaks for them. They are left out before the
 * best are picked, and the scorer gives 0 to any outfit that has one all the same.
 */
export function isRuledOut(
  {
    slot,
    category,
    colors,
    warmth,
  }: Pick<ItemAttributes, 'slot' | 'category' | 'colors' | 'warmth'>,
  { occasionType, formalityTarget, avoidColors, season }: RuleContext,
): boolean {
  if (formalityTarget.min >= FORMAL && NEVER_FORMAL.includes(category)) return true;
  if (HOT_SEASONS.includes(season) && warmth >= WINTER_WEAR && !NOT_CLOTHES.includes(slot)) {
    return true;
  }
  const [main] = colors;
  if (!main) return false;
  return isOneOf(main, avoidColors) || (occasionType === 'funeral' && isStrong(main));
}
