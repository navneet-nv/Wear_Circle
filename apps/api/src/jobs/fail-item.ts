import type { ItemFailureReason } from '@wearcircle/shared';
import { UnrecoverableError } from 'bullmq';
import { AiError } from '../ai/ai-error.ts';
import * as itemRepo from '../modules/items/item.repo.ts';
import type { JobRun } from './workers.ts';

type Context = {
  userId: string;
  itemId: string;
  run: JobRun;
  reasonFor: (error: unknown) => ItemFailureReason;
};

/**
 * Does the work of an item's job. When it fails and no attempt can follow, the item is marked as
 * failed first, so the user sees a reason and a retry button instead of an endless "Analysing".
 */
export async function failItemWhenOver(context: Context, work: () => Promise<void>): Promise<void> {
  const { userId, itemId, run, reasonFor } = context;
  try {
    await work();
  } catch (error) {
    const isHopeless = error instanceof AiError && !error.retryable;
    if (!isHopeless && !run.isLastAttempt) throw error;
    await itemRepo.markFailed(userId, itemId, reasonFor(error));
    throw isHopeless ? new UnrecoverableError(error.message) : error;
  }
}
