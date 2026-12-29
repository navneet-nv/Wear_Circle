import { createAi } from '../ai/index.ts';
import type { AuthProvider } from '../auth/auth-provider.ts';
import type { Env } from '../config/env.ts';
import type { Logger } from '../lib/logger.ts';
import { closeRedis, createWorkerRedis } from '../lib/redis.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import { SWEEP_EVERY_MS } from './item-sweep.ts';
import { createProcessors } from './processors.ts';
import type { Queues } from './queues.ts';
import { startWorkers } from './workers.ts';

type RunJobsOptions = {
  env: Env;
  logger: Logger;
  queues: Queues;
  storage: PhotoStorage;
  auth: Pick<AuthProvider, 'deleteUser'>;
};

export type RunningJobs = {
  /** Stops taking jobs and resolves when the running ones have finished. */
  finish(): Promise<void>;
  disconnect(): Promise<void>;
};

/** Handles background jobs in this process: the worker, or on a small setup the API itself. */
export async function runJobs(options: RunJobsOptions): Promise<RunningJobs> {
  const { env, logger, queues, storage, auth } = options;
  const connection = createWorkerRedis(env.REDIS_URL, logger);
  const workers = startWorkers({
    connection,
    processors: createProcessors({ env, ai: createAi(env, logger), auth, storage, queues, logger }),
    logger,
    concurrency: env.WORKER_CONCURRENCY,
  });
  await queues.repeat('item-sweep', {}, SWEEP_EVERY_MS);
  return { finish: () => workers.close(), disconnect: () => closeRedis(connection) };
}
