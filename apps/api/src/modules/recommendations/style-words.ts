import type { ParsedOccasion } from '@wearwise/shared';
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

/** "a", "a and b", "a, b and c" */
export function listWords(words: string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}
