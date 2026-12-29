import type { DataExport } from '@wearcircle/shared';
import { purgeJob, PURGE_AFTER_MS, PURGE_AGAIN_AFTER_MS } from '../../jobs/account-purge.ts';
import type { Queues } from '../../jobs/queues.ts';
import type { Logger } from '../../lib/logger.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { toItem } from '../items/item.mapper.ts';
import * as itemRepo from '../items/item.repo.ts';
import type { RecommendationDoc } from '../recommendations/recommendation.model.ts';
import * as recommendationRepo from '../recommendations/recommendation.repo.ts';
import * as userRepo from '../users/user.repo.ts';
import { getMe } from '../users/user.service.ts';
import type { WearLogDoc } from '../wearlogs/wear-log.model.ts';
import * as wearLogRepo from '../wearlogs/wear-log.repo.ts';

type Dependencies = {
  storage: Pick<PhotoStorage, 'photoUrl'>;
  queues: Pick<Queues, 'add'>;
  logger: Logger;
  now?: () => Date;
};

export type AccountService = {
  /** Everything we store about the user. */
  exportData(userId: string): Promise<DataExport>;
  /** Closes the account at once and starts the removal of everything in it. */
  requestDeletion(userId: string): Promise<void>;
};

const toDay = (date: Date) => date.toISOString().slice(0, 10);

function toExportedRecommendation(doc: RecommendationDoc): DataExport['recommendations'][number] {
  const { date, ...input } = doc.input;
  return {
    id: doc._id.toString(),
    createdAt: doc.createdAt.toISOString(),
    input: { ...input, ...(date && { date: toDay(date) }) },
    occasion: doc.occasion,
    outfits: doc.outfits.map(({ title, reason, itemIds, rating }) => ({
      title,
      reason,
      itemIds: itemIds.map(String),
      rating: rating ?? null,
    })),
    missingAdvice: doc.missingAdvice ?? null,
    comment: doc.comment ?? null,
  };
}

const toExportedWearLog = (doc: WearLogDoc): DataExport['wearLogs'][number] => ({
  id: doc._id.toString(),
  wornOn: toDay(doc.wornOn),
  occasionType: doc.occasionType,
  itemIds: doc.itemIds.map(String),
  recommendationId: doc.recommendationId.toString(),
});

export function createAccountService(dependencies: Dependencies): AccountService {
  const { storage, queues, logger, now = () => new Date() } = dependencies;
  return {
    async exportData(userId) {
      const [account, items, recommendations, wearLogs] = await Promise.all([
        getMe(userId),
        itemRepo.findAll(userId),
        recommendationRepo.findAll(userId),
        wearLogRepo.findAll(userId),
      ]);
      return {
        exportedAt: now().toISOString(),
        account,
        items: items.map((item) => toItem(item, storage)),
        recommendations: recommendations.map(toExportedRecommendation),
        wearLogs: wearLogs.map(toExportedWearLog),
      };
    },

    async requestDeletion(userId) {
      await userRepo.requestDeletion(userId, now());
      try {
        await queues.add('account-purge', { userId }, purgeJob(userId, PURGE_AFTER_MS));
        await queues.add('account-purge', { userId }, purgeJob(userId, PURGE_AGAIN_AFTER_MS));
      } catch (error) {
        // The account is closed already, and the sweep finds it without a job
        logger.error({ err: error }, 'account purge not queued');
      }
    },
  };
}
