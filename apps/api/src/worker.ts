import { loadEnvOrExit } from './config/load-env.ts';
import { processors } from './jobs/processors.ts';
import { startWorkers } from './jobs/workers.ts';
import { connectServicesOrExit } from './lib/connect-services.ts';
import { disconnectDb } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { closeRedis, createWorkerRedis } from './lib/redis.ts';
import { createShutdown } from './lib/shutdown.ts';

// Runs background jobs as a separate process. With RUN_WORKER_IN_PROCESS=true the API does it.
const env = loadEnvOrExit();
const logger = createLogger(env);
const redis = await connectServicesOrExit(env, logger);
const workerRedis = createWorkerRedis(env.REDIS_URL, logger);

const workers = startWorkers({
  connection: workerRedis,
  processors,
  logger,
  concurrency: env.WORKER_CONCURRENCY,
});
logger.info('worker running');

const shutdown = createShutdown({
  finishWork: () => workers.close(),
  closeResources: async () => {
    await Promise.all([closeRedis(redis), closeRedis(workerRedis), disconnectDb()]);
  },
  logger,
  exit: (code) => process.exit(code),
  // Render kills the process after 30 s. A job cut off here is picked up again by the next worker.
  timeoutMs: 25_000,
});
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
