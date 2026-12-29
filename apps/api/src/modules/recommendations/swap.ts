import type { ItemAttributes, ParsedOccasion } from '@wearwise/shared';
import type { WearableItem } from '../items/item-candidates.repo.ts';
import type { ItemDoc } from '../items/item.model.ts';
import { accessoryFits } from './assembler.ts';
import { outfitColorScore } from './color.ts';
import { isFestive } from './occasion-traits.ts';
import type { ScoredOutfit } from './outfit-ranking.ts';
import { mainItems, type Outfit } from './outfit.ts';
import type { OutfitDoc } from './recommendation.model.ts';
import type { CandidateItem } from './retrieval.ts';
import { scoreOutfit, type ScoreContext } from './scorer.ts';

// How well an item fits the words of the user is only known while the AI helps. Neutral for all.
const asCandidate = (item: WearableItem): CandidateItem => ({ ...item, similarity: null });

/** A saved outfit as the scorer knows it. Null when a piece of it no longer exists. */
export function toOutfit({ template, itemIds }: OutfitDoc, items: ItemDoc[]): Outfit | null {
  const byId = new Map(items.map((item) => [item._id.toString(), item]));
  const pieces = itemIds.flatMap((id) => {
    const item = byId.get(id.toString());
    if (!item?.attributes) return [];
    const { attributes, stats } = item;
    return [asCandidate({ id: id.toString(), attributes, stats })];
  });
  if (pieces.length < itemIds.length) return null;
  const inSlot = (slot: string) => pieces.filter(({ attributes }) => attributes.slot === slot);
  return {
    template,
    core: pieces.filter(({ attributes }) => !['outerwear', 'accessory'].includes(attributes.slot)),
    layer: inSlot('outerwear')[0] ?? null,
    accessories: inSlot('accessory'),
  };
}

function withPiece(outfit: Outfit, replacedId: string, item: CandidateItem): Outfit {
  const exchange = (piece: CandidateItem) => (piece.id === replacedId ? item : piece);
  return {
    ...outfit,
    core: outfit.core.map(exchange),
    layer: outfit.layer && exchange(outfit.layer),
    accessories: outfit.accessories.map(exchange),
  };
}

type SwapInput = {
  outfit: Outfit;
  replacedId: string;
  wardrobe: WearableItem[];
  occasion: ParsedOccasion;
  context: ScoreContext;
};
export type SwapResult = { item: WearableItem; outfit: ScoredOutfit };

/**
 * Every item that can take the place of a piece, with the outfit it makes, best first. The other
 * clothes stay. An accessory that needs what was taken away goes too: no tie without a shirt.
 */
export function findSwaps(input: SwapInput): SwapResult[] {
  const { outfit, replacedId, wardrobe, occasion, context } = input;
  const pieces = [...mainItems(outfit), ...outfit.accessories];
  const replaced = pieces.find(({ id }) => id === replacedId);
  if (!replaced) return [];

  const isAccessory = replaced.attributes.slot === 'accessory';
  const otherKinds = outfit.accessories
    .filter(({ id }) => id !== replacedId)
    .map(({ attributes }) => attributes.category);
  const looks = (attributes: ItemAttributes[]) =>
    outfitColorScore(attributes, { isFestive: isFestive(occasion.occasionType) });

  return wardrobe
    .filter(({ id, attributes: { slot, category } }) => {
      if (slot !== replaced.attributes.slot || pieces.some((piece) => piece.id === id))
        return false;
      return !isAccessory || !otherKinds.includes(category);
    })
    .flatMap((item) => {
      const changed = withPiece(outfit, replacedId, asCandidate(item));
      const fits = (accessory: CandidateItem) => accessoryFits(accessory, changed, occasion.season);
      if (isAccessory && !fits(asCandidate(item))) return [];
      const complete = { ...changed, accessories: changed.accessories.filter(fits) };
      const score = scoreOutfit(complete, occasion, context);
      const all = [...mainItems(complete), ...complete.accessories];
      const color = looks(all.map(({ attributes }) => attributes));
      return score.total > 0 ? [{ item, color, outfit: { ...complete, score } }] : [];
    })
    .toSorted((a, b) => b.outfit.score.total - a.outfit.score.total || b.color - a.color)
    .map(({ item, outfit: result }) => ({ item, outfit: result }));
}
