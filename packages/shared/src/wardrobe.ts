import type { Slot } from './taxonomy.ts';

/** "a", "a and b", "a, b and c" */
export function listWords(words: readonly string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}

/**
 * What a wardrobe needs before it can make an outfit, such as "a top" and "a pair of shoes". Empty
 * when it has enough: shoes, and either a top and a bottom or a one-piece.
 */
export function missingPieces(counts: Record<Slot, number>): string[] {
  const missing: string[] = [];
  if (counts.one_piece === 0) {
    if (counts.top === 0) missing.push('a top');
    if (counts.bottom === 0) missing.push('a bottom');
  }
  if (counts.footwear === 0) missing.push('a pair of shoes');
  return missing;
}

/** The same in words: "a top and a pair of shoes". Null when nothing is missing. */
export function wardrobeGap(counts: Record<Slot, number>): string | null {
  return listWords(missingPieces(counts)) || null;
}
