import { createServer } from 'node:http';
import { createApp } from './app.ts';
import { createAuth } from './auth/index.ts';
import { loadEnvOrExit } from './config/load-env.ts';
import { processors } from './jobs/processors.ts';
import { createQueues } from './jobs/queues.ts';
import { startWorkers } from './jobs/workers.ts';
import { connectServicesOrExit } from './lib/connect-services.ts';
import { disconnectDb, isDbReady } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { closeRedis, createWorkerRedis } from './lib/redis.ts';
import { createShutdown, drain } from './lib/shutdown.ts';
import { createIdempotency } from './middleware/idempotency.ts';
import { createRateLimiter } from './middleware/rate-limit.ts';
import { createCloudinaryStorage } from './storage/cloudinary-storage.ts';

const env = loadEnvOrExit();
const logger = createLogger(env);
const redis = await connectServicesOrExit(env, logger);

const queues = createQueues({ connection: redis, logger });

const app = createApp({
  env,
  logger,
  auth: createAuth(env),
  rateLimiter: createRateLimiter({ redis, logger }),
  idempotency: createIdempotency({ redis, logger }),
  storage: createCloudinaryStorage(env),
  queues,
  isReady: () => isDbReady() && redis.status === 'ready',
});
const server = createServer(app);
server.requestTimeout = 30_000;
server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'api listening'));

const workerRedis = env.RUN_WORKER_IN_PROCESS ? createWorkerRedis(env.REDIS_URL, logger) : null;
const workers =
  workerRedis &&
  startWorkers({
    connection: workerRedis,
    processors,
    logger,
    concurrency: env.WORKER_CONCURRENCY,
  });
if (workers) logger.info('worker running inside the api');

const shutdown = createShutdown({
  finishWork: () => Promise.all([drain(server), workers?.close()]),
  closeResources: async () => {
    await queues.close();
    await Promise.all([closeRedis(redis), workerRedis && closeRedis(workerRedis), disconnectDb()]);
  },
  logger,
  exit: (code) => process.exit(code),
});
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
