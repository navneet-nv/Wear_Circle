import type {
  CreateWearLog,
  Item,
  ListWearLogsQuery,
  WearLog,
  WearLogPage,
} from '@wearwise/shared';
import { conflict, notFound } from '../../lib/errors.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { toItem } from '../items/item.mapper.ts';
import * as itemRepo from '../items/item.repo.ts';
import * as recommendationRepo from '../recommendations/recommendation.repo.ts';
import { dateInIndia } from '../recommendations/season.ts';
import type { WearLogDoc } from './wear-log.model.ts';
import * as wearLogRepo from './wear-log.repo.ts';

type Dependencies = { storage: Pick<PhotoStorage, 'photoUrl'>; now?: () => Date };

export type WearLogService = {
  /** "I'll wear this": saves the outfit for the day of its occasion, or for today. */
  wear(userId: string, request: CreateWearLog): Promise<WearLog>;
  remove(userId: string, id: string): Promise<void>;
  list(userId: string, query: ListWearLogsQuery): Promise<WearLogPage>;
};

export const toDay = (date: Date): string => date.toISOString().slice(0, 10);

export function createWearLogService({
  storage,
  now = () => new Date(),
}: Dependencies): WearLogService {
  async function populate(userId: string, logs: WearLogDoc[]): Promise<WearLog[]> {
    const ids = logs.flatMap(({ itemIds }) => itemIds.map(String));
    const items = await itemRepo.findByIds(userId, [...new Set(ids)]);
    const byId = new Map<string, Item>(
      items.map((item) => [item._id.toString(), toItem(item, storage)]),
    );
    return logs.map(({ _id, itemIds, wornOn, occasionType, recommendationId }) => {
      const found = itemIds.flatMap((id) => byId.get(id.toString()) ?? []);
      return {
        id: _id.toString(),
        wornOn: toDay(wornOn),
        occasionType,
        items: found,
        isComplete: found.length === itemIds.length,
        recommendationId: recommendationId.toString(),
      };
    });
  }

  async function refreshStats(userId: string, { itemIds }: WearLogDoc): Promise<void> {
    await itemRepo.setStats(userId, await wearLogRepo.countWears(userId, itemIds.map(String)));
  }

  return {
    async wear(userId, { recommendationId, outfitIndex }) {
      const recommendation = await recommendationRepo.findById(userId, recommendationId);
      const outfit = recommendation?.outfits[outfitIndex];
      if (!recommendation || !outfit) throw notFound('We could not find this outfit.');
      const owned = await itemRepo.findByIds(userId, outfit.itemIds.map(String));
      if (owned.length < outfit.itemIds.length) {
        const detail = 'Something from this outfit is no longer in your wardrobe.';
        throw conflict('outfit-incomplete', detail);
      }

      const today = dateInIndia(now());
      const { date } = recommendation.input;
      const isAhead = date !== undefined && toDay(date) > today;
      const log = await wearLogRepo.save(userId, {
        itemIds: outfit.itemIds,
        wornOn: isAhead ? date : new Date(today),
        occasionType: recommendation.occasion.occasionType,
        recommendationId: recommendation._id,
        outfitIndex,
      });
      await refreshStats(userId, log);
      const [saved] = await populate(userId, [log]);
      if (!saved) throw new Error('a wear log got lost');
      return saved;
    },

    async remove(userId, id) {
      const log = await wearLogRepo.remove(userId, id);
      if (!log) throw notFound('We could not find this in your history.');
      await refreshStats(userId, log);
    },

    async list(userId, query) {
      const { logs, nextCursor } = await wearLogRepo.list(userId, query);
      return { data: await populate(userId, logs), nextCursor };
    },
  };
}
