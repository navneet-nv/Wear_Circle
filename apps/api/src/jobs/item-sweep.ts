import type { Logger } from '../lib/logger.ts';
import * as itemRepo from '../modules/items/item.repo.ts';
import type { Queues } from './queues.ts';
import type { Processor } from './workers.ts';

export const SWEEP_EVERY_MS = 5 * 60_000;
/** Three attempts with their waits take under three minutes. After this, the job is lost. */
const STUCK_AFTER_MS = 10 * 60_000;
const BATCH = 100;

type Dependencies = { queues: Pick<Queues, 'add' | 'waiting'>; logger: Logger };

/**
 * Work that must happen even if Redis forgets every job: it starts from the database. Rescues items
 * whose analysis got lost, and removes deleted items when their recovery time is over.
 */
export function createItemSweep({ queues, logger }: Dependencies): Processor<'item-sweep'> {
  /** Each stuck item gets one more chance, then it is marked as failed. */
  async function rescueStuck(): Promise<void> {
    // With a long line those items are not stuck, only waiting for their turn
    if ((await queues.waiting('item-analysis')) + (await queues.waiting('item-embed')) > 0) return;

    const stuck = await itemRepo.findStuck(new Date(Date.now() - STUCK_AFTER_MS), BATCH);
    for (const { userId, itemId, since, requeued } of stuck) {
      if (requeued) {
        await itemRepo.markFailed(userId, itemId, 'ai_error');
        continue;
      }
      // The ID belongs to this one time the item got stuck, so sweeping twice adds one job
      const jobId = `rescue-${itemId}-${since.getTime()}`;
      await queues.add('item-analysis', { userId, itemId }, { jobId });
      await itemRepo.markRequeued(userId, itemId);
    }
    if (stuck.length > 0) logger.warn({ items: stuck.length }, 'swept items that were stuck');
  }

  async function removeExpired(): Promise<void> {
    const expired = await itemRepo.findExpired(BATCH);
    for (const { userId, itemId } of expired) {
      // One job per item at a time. It frees its ID when it ends, so a failed one is tried again.
      const options = { jobId: `cleanup-${itemId}`, removeOnComplete: true, removeOnFail: true };
      await queues.add('asset-cleanup', { userId, itemId }, options);
    }
    if (expired.length > 0) logger.info({ items: expired.length }, 'removing expired items');
  }

  return async () => {
    // Side by side, so trouble with one never holds up the other
    const results = await Promise.allSettled([rescueStuck(), removeExpired()]);
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  };
}
