import type { Item, Recommendation, Worn } from '@wearcircle/shared';
import type { RecommendationDoc } from './recommendation.model.ts';

/** The public shape. Items that no longer exist are left out, and their outfit is incomplete. */
export function toRecommendation(
  { _id, input, occasion, outfits, missingAdvice, engine, createdAt }: RecommendationDoc,
  itemsById: ReadonlyMap<string, Item>,
  wornAt: (index: number) => Worn | null,
): Recommendation {
  const { date, ...rest } = input;
  return {
    id: _id.toString(),
    input: { ...rest, ...(date && { date: date.toISOString().slice(0, 10) }) },
    occasion,
    outfits: outfits.map(({ itemIds, rating, ...outfit }, index) => {
      const items = itemIds.flatMap((id) => itemsById.get(id.toString()) ?? []);
      return {
        ...outfit,
        items,
        isComplete: items.length === itemIds.length,
        rating: rating ?? null,
        worn: wornAt(index),
      };
    }),
    missingAdvice: missingAdvice ?? null,
    engine: { mode: engine.mode },
    createdAt: createdAt.toISOString(),
  };
}
