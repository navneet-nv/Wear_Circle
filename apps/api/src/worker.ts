import { createAuth } from './auth/index.ts';
import { loadEnvOrExit } from './config/load-env.ts';
import { createQueues } from './jobs/queues.ts';
import { runJobs } from './jobs/run-jobs.ts';
import { connectServicesOrExit } from './lib/connect-services.ts';
import { disconnectDb } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { closeRedis } from './lib/redis.ts';
import { createShutdown } from './lib/shutdown.ts';
import { createCloudinaryStorage } from './storage/cloudinary-storage.ts';

// Runs background jobs as a separate process. With RUN_WORKER_IN_PROCESS=true the API does it.
const env = loadEnvOrExit();
const logger = createLogger(env);
const redis = await connectServicesOrExit(env, logger);
const queues = createQueues({ connection: redis, logger });
const storage = createCloudinaryStorage(env);
const jobs = await runJobs({ env, logger, queues, storage, auth: createAuth(env) });
logger.info('worker running');

const shutdown = createShutdown({
  finishWork: () => jobs.finish(),
  closeResources: async () => {
    await queues.close();
    await Promise.all([closeRedis(redis), jobs.disconnect(), disconnectDb()]);
  },
  logger,
  exit: (code) => process.exit(code),
  // Render kills the process after 30 s. A job cut off here is picked up again by the next worker.
  timeoutMs: 25_000,
});
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
