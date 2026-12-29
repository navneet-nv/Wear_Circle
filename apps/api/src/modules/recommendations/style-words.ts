import type { ParsedOccasion } from '@wearcircle/shared';
import { isFestive } from './occasion-traits.ts';

/** One word for how people dress for an occasion: "festive", "formal", "smart" or "casual". */
export function styleWord({
  occasionType,
  formalityTarget: { min },
}: Pick<ParsedOccasion, 'occasionType' | 'formalityTarget'>): string {
  if (min < 3) return 'casual';
  if (isFestive(occasionType)) return 'festive';
  return min >= 4 ? 'formal' : 'smart';
}
