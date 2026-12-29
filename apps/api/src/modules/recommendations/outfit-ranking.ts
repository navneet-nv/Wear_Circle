import { OUTFITS_PER_ANSWER, type ParsedOccasion } from '@wearwise/shared';
import { addAccessories, assembleOutfits, withLayers } from './assembler.ts';
import type { Outfit } from './outfit.ts';
import type { Candidates } from './retrieval.ts';
import { scoreOutfit, type Score, type ScoreContext } from './scorer.ts';

export type ScoredOutfit = Outfit & { score: Score };

export const FINALISTS = 12;
/** What the user is promised. */
const WANTED = OUTFITS_PER_ANSWER;
// An outfit this many points behind the best one is not worth showing for the sake of variety
const GOOD_MARGIN = 10;
const SHARED_ITEMS_ALLOWED = 1;
// A layer has to add warmth or formality. Its colour alone is worth less than this.
const LAYER_MARGIN = 3;

const idsOf = ({ core }: Outfit) => core.map(({ id }) => id);

function sharedItems(a: Outfit, b: Outfit): number {
  const ids = new Set(idsOf(b));
  return idsOf(a).filter((id) => ids.has(id)).length;
}

/**
 * The best outfits that differ from each other: no two share more than one of their main items. In
 * a small wardrobe that can leave fewer than three good ones. Good ones that share two come next
 * then, and only after that weaker ones. Expects the best first.
 */
export function pickDiverse(scored: ScoredOutfit[], count = FINALISTS): ScoredOutfit[] {
  const best = scored[0]?.score.total ?? 0;
  const isGood = ({ score }: ScoredOutfit) => score.total >= best - GOOD_MARGIN;

  const picked = new Set<ScoredOutfit>();
  for (const outfit of scored.filter(isGood)) {
    if (picked.size === count) break;
    const isDifferent = [...picked].every(
      (other) => sharedItems(outfit, other) <= SHARED_ITEMS_ALLOWED,
    );
    if (isDifferent) picked.add(outfit);
  }
  for (const outfit of scored) {
    if (picked.size >= Math.min(WANTED, count)) break;
    picked.add(outfit);
  }
  return scored.filter((outfit) => picked.has(outfit));
}

/** Builds outfits from the candidates and returns the best, best first. No AI involved. */
export function rankOutfits(
  { items }: Pick<Candidates, 'items'>,
  occasion: ParsedOccasion,
  context: ScoreContext,
): ScoredOutfit[] {
  const score = (outfit: Outfit): ScoredOutfit => ({
    ...outfit,
    score: scoreOutfit(outfit, occasion, context),
  });
  const scored = assembleOutfits(items)
    .map((outfit) => {
      const plain = score(outfit);
      const [best] = withLayers(outfit, items.outerwear, occasion)
        .map(score)
        .toSorted((a, b) => b.score.total - a.score.total);
      return best && best.score.total >= plain.score.total + LAYER_MARGIN ? best : plain;
    })
    .filter((outfit) => outfit.score.total > 0)
    .toSorted((a, b) => b.score.total - a.score.total);

  return pickDiverse(scored).map((outfit) => ({
    ...outfit,
    ...addAccessories(outfit, items.accessory, occasion),
  }));
}
