import { SLOTS, type ParsedOccasion, type Slot } from '@wearcircle/shared';
import type { Logger } from '../../lib/logger.ts';
import {
  findEmbeddings,
  findWearable,
  searchByMeaning,
  type WearableItem,
} from '../items/item-candidates.repo.ts';
import { choosePools, perSlot, type Coverage } from './candidate-pools.ts';

/** `similarity` is the cosine between item and occasion, -1 to 1. Null when it is not known. */
export type CandidateItem = WearableItem & { similarity: number | null };

export type Candidates = {
  items: Record<Slot, CandidateItem[]>;
  coverage: Record<Slot, Coverage>;
};

const KEEP: Record<Slot, number> = {
  top: 8,
  bottom: 6,
  one_piece: 6,
  footwear: 5,
  outerwear: 4,
  accessory: 6,
};
// Loading more embeddings than this takes longer than letting Atlas compare them
const COMPARE_HERE = 50;
// More than we keep, because items in a colour the user dislikes are among them
const SEARCH_LIMIT = 50;
const BELOW_ANY_SIMILARITY = -2;

/** Null when the two cannot be compared, for example because they come from different models. */
export function cosineSimilarity(a: number[], b: number[]): number | null {
  if (a.length !== b.length) return null;
  const product = a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
  const lengths = Math.hypot(...a) * Math.hypot(...b);
  return lengths > 0 ? product / lengths : null;
}

/** Best first. Without similarities, tags and dress level decide. */
function rank(
  pool: WearableItem[],
  similarities: Map<string, number>,
  { occasionType, formalityTarget: { min, max } }: ParsedOccasion,
): CandidateItem[] {
  const bySimilarity = (item: CandidateItem) => item.similarity ?? BELOW_ANY_SIMILARITY;
  const byTag = ({ attributes }: CandidateItem) =>
    attributes.occasions.includes(occasionType) ? 1 : 0;
  const offTarget = ({ attributes }: CandidateItem) =>
    Math.abs(attributes.formality - (min + max) / 2);

  return pool
    .map((item) => ({ ...item, similarity: similarities.get(item.id) ?? null }))
    .toSorted(
      (a, b) =>
        bySimilarity(b) - bySimilarity(a) ||
        byTag(b) - byTag(a) ||
        offTarget(a) - offTarget(b) ||
        a.id.localeCompare(b.id),
    );
}

type Dependencies = {
  logger: Logger;
  /** Tests pass their own, because it only works on Atlas. */
  search?: typeof searchByMeaning;
};

export function createCandidateFinder({ logger, search = searchByMeaning }: Dependencies) {
  /** Empty when Atlas could not help. The items are then compared here, which always works. */
  async function searchPool(userId: string, slot: Slot, pool: WearableItem[], embedding: number[]) {
    const formalities = [...new Set(pool.map(({ attributes }) => attributes.formality))].sort();
    try {
      const found = await search(userId, { slot, formalities, embedding, limit: SEARCH_LIMIT });
      if (found.length === 0) logger.warn({ slot }, 'vector search found nothing: check its index');
      return found;
    } catch (error) {
      logger.warn({ err: error, slot }, 'vector search failed');
      return [];
    }
  }

  async function compare(
    userId: string,
    pools: Record<Slot, WearableItem[]>,
    embedding: number[],
  ): Promise<Map<string, number>> {
    const similarities = new Map<string, number>();
    const compareHere: string[] = [];
    await Promise.all(
      SLOTS.map(async (slot) => {
        const pool = pools[slot];
        const found =
          pool.length > COMPARE_HERE ? await searchPool(userId, slot, pool, embedding) : [];
        for (const { id, similarity } of found) similarities.set(id, similarity);
        if (found.length === 0) compareHere.push(...pool.map(({ id }) => id));
      }),
    );
    if (compareHere.length === 0) return similarities;
    for (const item of await findEmbeddings(userId, compareHere)) {
      const similarity = cosineSimilarity(item.embedding, embedding);
      if (similarity !== null) similarities.set(item.id, similarity);
    }
    return similarities;
  }

  /**
   * The clothes of this user that are worth trying for an occasion, best first. Without an embedding
   * of the occasion (the AI is down) it still works, only less precisely.
   */
  return async function getCandidates(
    userId: string,
    occasion: ParsedOccasion,
    occasionEmbedding: number[] | null,
  ): Promise<Candidates> {
    const { pools, coverage } = choosePools(await findWearable(userId), occasion);
    const similarities = occasionEmbedding
      ? await compare(userId, pools, occasionEmbedding)
      : new Map<string, number>();
    const items = perSlot((slot) => rank(pools[slot], similarities, occasion).slice(0, KEEP[slot]));
    return { items, coverage };
  };
}
