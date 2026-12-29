import { UnrecoverableError, type JobsOptions } from 'bullmq';
import type { AuthProvider } from '../auth/auth-provider.ts';
import type { Env } from '../config/env.ts';
import * as itemRepo from '../modules/items/item.repo.ts';
import * as recommendationRepo from '../modules/recommendations/recommendation.repo.ts';
import * as userRepo from '../modules/users/user.repo.ts';
import * as wearLogRepo from '../modules/wearlogs/wear-log.repo.ts';
import { userFolder } from '../storage/photo-ids.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import type { Processor } from './workers.ts';

const MINUTE_MS = 60_000;

/** A request that is still running could save something after everything was removed. */
export const PURGE_AFTER_MS = MINUTE_MS;
/** The permission to upload a photo is valid for an hour, whatever happens to the account. */
export const PURGE_AGAIN_AFTER_MS = 70 * MINUTE_MS;

/** One job per user and time. It frees its ID when it ends, so a failed one can be added again. */
export const purgeJob = (userId: string, delay: number): JobsOptions => ({
  jobId: `purge-${userId}-${delay}`,
  delay,
  removeOnComplete: true,
  removeOnFail: true,
});

type Dependencies = {
  env: Pick<Env, 'APP_ENV'>;
  storage: Pick<PhotoStorage, 'deleteFolder'>;
  auth: Pick<AuthProvider, 'deleteUser'>;
};

/**
 * Removes everything about a user for good. Can stop anywhere and run again: our record of the user
 * goes last, because it knows that the account is closed and which sign-in belongs to it.
 */
export function createAccountPurge(dependencies: Dependencies): Processor<'account-purge'> {
  const { env, storage, auth } = dependencies;
  return async ({ userId }) => {
    const user = await userRepo.findById(userId);
    // Nobody is there any more in the second run. It looks for what arrived late.
    if (user && !user.deletionRequestedAt) {
      throw new UnrecoverableError('This account was never asked to be deleted');
    }
    await storage.deleteFolder(userFolder(env.APP_ENV, userId));
    await itemRepo.removeAll(userId);
    await recommendationRepo.removeAll(userId);
    await wearLogRepo.removeAll(userId);
    if (!user) return;
    await auth.deleteUser(user.clerkUserId);
    await userRepo.remove(userId);
  };
}
