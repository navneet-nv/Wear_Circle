import {
  dateInIndia,
  wardrobeGap,
  type ListRecommendationsQuery,
  type Recommendation,
  type RecommendationPage,
  type RecommendRequest,
  type SendFeedback,
  type Swap,
  type SwapOptions,
} from '@wearcircle/shared';
import type { LLMProvider } from '../../ai/provider.ts';
import { AppError, conflict, notFound } from '../../lib/errors.ts';
import type { Logger } from '../../lib/logger.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { countWearable, findWearable } from '../items/item-candidates.repo.ts';
import { toItem } from '../items/item.mapper.ts';
import * as itemRepo from '../items/item.repo.ts';
import * as userRepo from '../users/user.repo.ts';
import type { WearLogDoc } from '../wearlogs/wear-log.model.ts';
import * as wearLogRepo from '../wearlogs/wear-log.repo.ts';
import { toDay } from '../wearlogs/wear-log.service.ts';
import { createEngine, withAvoidedColors } from './engine.ts';
import { describeOutfit } from './fallback.ts';
import { loadHistory } from './history.ts';
import { toRecommendation } from './recommendation.mapper.ts';
import type { RecommendationDoc } from './recommendation.model.ts';
import * as recommendationRepo from './recommendation.repo.ts';
import { findSwaps, toOutfit } from './swap.ts';

type Dependencies = {
  ai: LLMProvider;
  logger: Logger;
  storage: Pick<PhotoStorage, 'photoUrl'>;
  now?: () => Date;
};

type OutfitAddress = { id: string; index: number };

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
  sendFeedback(userId: string, id: string, feedback: SendFeedback): Promise<Recommendation>;
  /** The five best items that can take the place of a piece. */
  findSwaps(userId: string, outfit: OutfitAddress, replace: string): Promise<SwapOptions>;
  swap(userId: string, outfit: OutfitAddress, swap: Swap): Promise<Recommendation>;
};

const SWAPS_SHOWN = 5;

/** The latest entry about exactly these clothes. After a swap, earlier ones are about others. */
function findLog(logs: WearLogDoc[], { _id, outfits }: RecommendationDoc, index: number) {
  const itemsKey = wearLogRepo.itemsKeyOf(outfits[index]?.itemIds ?? []);
  return logs.find(
    (log) =>
      log.recommendationId.equals(_id) && log.outfitIndex === index && log.itemsKey === itemsKey,
  );
}

export function createRecommendationService({
  ai,
  logger,
  storage,
  now = () => new Date(),
}: Dependencies): RecommendationService {
  /** Loads the items of all these recommendations, and when they were worn, at once. */
  async function populate(userId: string, docs: RecommendationDoc[]): Promise<Recommendation[]> {
    const ids = docs.flatMap(({ outfits }) => outfits.flatMap(({ itemIds }) => itemIds));
    const [items, logs] = await Promise.all([
      itemRepo.findByIds(userId, [...new Set(ids.map(String))]),
      wearLogRepo.findByRecommendations(
        userId,
        docs.map(({ _id }) => _id),
      ),
    ]);
    const byId = new Map(items.map((item) => [item._id.toString(), toItem(item, storage)]));
    return docs.map((doc) =>
      toRecommendation(doc, byId, (index) => {
        const log = findLog(logs, doc, index);
        return log ? { id: log._id.toString(), wornOn: toDay(log.wornOn) } : null;
      }),
    );
  }

  const recommendationNotFound = () => notFound('We could not find these outfit ideas.');
  const outfitNotFound = () => notFound('We could not find this outfit.');

  /** Everything a swap has to know. Refuses when the outfit can no longer be changed. */
  async function openForSwap(userId: string, { id, index }: OutfitAddress, replacedId: string) {
    const [doc, user] = await Promise.all([
      recommendationRepo.findById(userId, id),
      userRepo.findById(userId),
    ]);
    const before = doc?.outfits[index];
    if (!doc || !user || !before) throw outfitNotFound();
    if (!before.itemIds.some((itemId) => itemId.toString() === replacedId)) {
      throw notFound('This piece is not part of the outfit.');
    }

    const day = new Date(doc.input.date ?? dateInIndia(now()));
    const [items, logs, wardrobe, context] = await Promise.all([
      itemRepo.findByIds(userId, before.itemIds.map(String)),
      wearLogRepo.findByRecommendations(userId, [doc._id]),
      findWearable(userId),
      loadHistory(userId, { day, occasionType: doc.occasion.occasionType }),
    ]);
    const worn = findLog(logs, doc, index);
    if (worn && toDay(worn.wornOn) >= dateInIndia(now())) {
      throw conflict('outfit-worn', 'You are wearing this outfit. Undo that before you change it.');
    }
    const outfit = toOutfit(before, items);
    if (!outfit) {
      const detail = 'Something from this outfit is no longer in your wardrobe.';
      throw conflict('outfit-incomplete', detail);
    }
    const occasion = withAvoidedColors(doc.occasion, user.profile.avoidColors);
    return { doc, before, swaps: findSwaps({ outfit, replacedId, wardrobe, occasion, context }) };
  }

  async function populateOne(userId: string, doc: RecommendationDoc): Promise<Recommendation> {
    const [recommendation] = await populate(userId, [doc]);
    if (!recommendation) throw new Error('a recommendation got lost');
    return recommendation;
  }

  return {
    async requireWardrobe(userId) {
      const gap = wardrobeGap(await countWearable(userId));
      if (!gap) return;
      throw new AppError({
        status: 422,
        code: 'wardrobe-incomplete',
        title: 'Wardrobe incomplete',
        detail: `Add ${gap} first, so that we can put outfits together.`,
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
      if (!doc) throw recommendationNotFound();
      return populateOne(userId, doc);
    },

    async sendFeedback(userId, id, { rating, comment }) {
      let doc = comment ? await recommendationRepo.setComment(userId, id, comment) : null;
      if (comment && !doc) throw recommendationNotFound();
      if (rating) {
        doc = await recommendationRepo.setRating(userId, id, rating);
        if (!doc) throw outfitNotFound();
      }
      if (!doc) throw new Error('feedback without a rating or a comment');
      return populateOne(userId, doc);
    },

    async findSwaps(userId, address, replace) {
      const { swaps } = await openForSwap(userId, address, replace);
      const best = swaps.slice(0, SWAPS_SHOWN).map(({ item }) => item.id);
      const items = await itemRepo.findByIds(userId, best);
      const byId = new Map(items.map((item) => [item._id.toString(), item]));
      return {
        data: best.flatMap((itemId) => {
          const item = byId.get(itemId);
          return item ? [toItem(item, storage)] : [];
        }),
      };
    },

    async swap(userId, address, { replace, with: replacement }) {
      const { doc, before, swaps } = await openForSwap(userId, address, replace);
      const chosen = swaps.find(({ item }) => item.id === replacement);
      if (!chosen)
        throw conflict(
          'swap-not-possible',
          'This item does not go with the outfit. Please choose another one.',
        );

      // The old title and reason can be about the piece that is gone
      const otherTitles = doc.outfits.filter((outfit) => outfit !== before);
      const after = describeOutfit(
        chosen.outfit,
        doc.occasion,
        new Set(otherTitles.map(({ title }) => title)),
      );
      const { id, index } = address;
      const saved = await recommendationRepo.replaceOutfit(userId, id, { index, before, after });
      if (!saved) throw conflict('outfit-changed', 'This outfit was changed. Reload the page.');
      return populateOne(userId, saved);
    },
  };
}
