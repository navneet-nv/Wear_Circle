import type { Category, ItemAttributes, ParsedOccasion } from '@wearwise/shared';
import { isOneOf, isStrong } from './color.ts';

const NEVER_FORMAL: Category[] = ['shorts', 'track_pants', 'slippers', 'sports_shoes'];
const FORMAL = 4;

export type RuleContext = Pick<ParsedOccasion, 'occasionType' | 'formalityTarget' | 'avoidColors'>;

/**
 * Clothes that are wrong for an occasion whatever else speaks for them. They are left out before the
 * best are picked, and the scorer gives 0 to any outfit that has one all the same.
 */
export function isRuledOut(
  { category, colors }: Pick<ItemAttributes, 'category' | 'colors'>,
  { occasionType, formalityTarget, avoidColors }: RuleContext,
): boolean {
  if (formalityTarget.min >= FORMAL && NEVER_FORMAL.includes(category)) return true;
  const [main] = colors;
  if (!main) return false;
  return isOneOf(main, avoidColors) || (occasionType === 'funeral' && isStrong(main));
}
