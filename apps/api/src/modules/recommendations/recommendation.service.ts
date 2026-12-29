import type {
  ListRecommendationsQuery,
  Recommendation,
  RecommendationPage,
  RecommendRequest,
} from '@wearwise/shared';
import type { LLMProvider } from '../../ai/provider.ts';
import { AppError, notFound } from '../../lib/errors.ts';
import type { Logger } from '../../lib/logger.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { findWearableSlots } from '../items/item-candidates.repo.ts';
import { toItem } from '../items/item.mapper.ts';
import * as itemRepo from '../items/item.repo.ts';
import * as userRepo from '../users/user.repo.ts';
import { createEngine } from './engine.ts';
import { toRecommendation } from './recommendation.mapper.ts';
import type { RecommendationDoc } from './recommendation.model.ts';
import * as recommendationRepo from './recommendation.repo.ts';
import { listWords } from './style-words.ts';

type Dependencies = {
  ai: LLMProvider;
  logger: Logger;
  storage: Pick<PhotoStorage, 'photoUrl'>;
};

export type RecommendationService = {
  /** Throws 422 and says what to add when the wardrobe cannot make a single outfit. */
  requireWardrobe(userId: string): Promise<void>;
  recommend(
    userId: string,
    input: RecommendRequest,
    options: { requestId: string },
  ): Promise<Recommendation>;
  list(userId: string, query: ListRecommendationsQuery): Promise<RecommendationPage>;
  get(userId: string, id: string): Promise<Recommendation>;
};

export function createRecommendationService({
  ai,
  logger,
  storage,
}: Dependencies): RecommendationService {
  /** Loads the items of all these recommendations at once. */
  async function populate(userId: string, docs: RecommendationDoc[]): Promise<Recommendation[]> {
    const ids = docs.flatMap(({ outfits }) => outfits.flatMap(({ itemIds }) => itemIds));
    const items = await itemRepo.findByIds(userId, [...new Set(ids.map(String))]);
    const byId = new Map(items.map((item) => [item._id.toString(), toItem(item, storage)]));
    return docs.map((doc) => toRecommendation(doc, byId));
  }

  async function populateOne(userId: string, doc: RecommendationDoc): Promise<Recommendation> {
    const [recommendation] = await populate(userId, [doc]);
    if (!recommendation) throw new Error('a recommendation got lost');
    return recommendation;
  }

  return {
    async requireWardrobe(userId) {
      const slots = await findWearableSlots(userId);
      const missing: string[] = [];
      if (!slots.includes('one_piece')) {
        if (!slots.includes('top')) missing.push('a top');
        if (!slots.includes('bottom')) missing.push('a bottom');
      }
      if (!slots.includes('footwear')) missing.push('a pair of shoes');
      if (missing.length === 0) return;
      throw new AppError({
        status: 422,
        code: 'wardrobe-incomplete',
        title: 'Wardrobe incomplete',
        detail: `Add ${listWords(missing)} first, so that we can put outfits together.`,
      });
    },

    async recommend(userId, input, { requestId }) {
      const user = await userRepo.findById(userId);
      if (!user) throw notFound('We could not find your account.');
      const suggest = createEngine({ ai, logger: logger.child({ requestId }) });
      const suggestion = await suggest(userId, input, user.profile);
      return populateOne(userId, await recommendationRepo.create(userId, input, suggestion));
    },

    async list(userId, query) {
      const { recommendations, nextCursor } = await recommendationRepo.list(userId, query);
      return { data: await populate(userId, recommendations), nextCursor };
    },

    async get(userId, id) {
      const doc = await recommendationRepo.findById(userId, id);
      if (!doc) throw notFound('We could not find these outfit ideas.');
      return populateOne(userId, doc);
    },
  };
}
