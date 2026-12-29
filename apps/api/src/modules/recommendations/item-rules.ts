import type {
  Category,
  ItemAttributes,
  OccasionType,
  ParsedOccasion,
  Season,
  Slot,
} from '@wearcircle/shared';
import { isOneOf, isStrong } from './color.ts';

const NEVER_FORMAL: Category[] = ['shorts', 'track_pants', 'slippers', 'sports_shoes'];
// Places where people are expected to be covered
const MODEST: OccasionType[] = ['religious_ceremony', 'funeral', 'office', 'interview'];
const NEVER_MODEST: Category[] = ['shorts', 'crop_top', 'tank_top'];
const SPORTY_SHOES: Category[] = ['sports_shoes', 'sneakers'];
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
  if (MODEST.includes(occasionType) && NEVER_MODEST.includes(category)) return true;
  // Nobody goes to the gym in a saree or in heels
  if (occasionType === 'sports') {
    if (slot === 'one_piece') return true;
    if (slot === 'footwear' && !SPORTY_SHOES.includes(category)) return true;
  }
  if (HOT_SEASONS.includes(season) && warmth >= WINTER_WEAR && !NOT_CLOTHES.includes(slot)) {
    return true;
  }
  const [main] = colors;
  if (!main) return false;
  return isOneOf(main, avoidColors) || (occasionType === 'funeral' && isStrong(main));
}
