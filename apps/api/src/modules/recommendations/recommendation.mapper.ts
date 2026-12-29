import type { Item, Recommendation } from '@wearwise/shared';
import type { RecommendationDoc } from './recommendation.model.ts';

/** The public shape. Items that no longer exist are left out, and their outfit is incomplete. */
export function toRecommendation(
  { _id, input, occasion, outfits, missingAdvice, engine, createdAt }: RecommendationDoc,
  itemsById: ReadonlyMap<string, Item>,
): Recommendation {
  const { date, ...rest } = input;
  return {
    id: _id.toString(),
    input: { ...rest, ...(date && { date: date.toISOString().slice(0, 10) }) },
    occasion,
    outfits: outfits.map(({ itemIds, ...outfit }) => {
      const items = itemIds.flatMap((id) => itemsById.get(id.toString()) ?? []);
      return { ...outfit, items, isComplete: items.length === itemIds.length };
    }),
    missingAdvice: missingAdvice ?? null,
    engine: { mode: engine.mode },
    createdAt: createdAt.toISOString(),
  };
}
