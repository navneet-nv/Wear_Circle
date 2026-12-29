import { createServer } from 'node:http';
import { createAi } from './ai/index.ts';
import { createApp } from './app.ts';
import { createAuth } from './auth/index.ts';
import { loadEnvOrExit } from './config/load-env.ts';
import { createQueues } from './jobs/queues.ts';
import { runJobs } from './jobs/run-jobs.ts';
import { connectServicesOrExit } from './lib/connect-services.ts';
import { disconnectDb, isDbReady } from './lib/db.ts';
import { createLogger } from './lib/logger.ts';
import { closeRedis } from './lib/redis.ts';
import { createShutdown, drain } from './lib/shutdown.ts';
import { createIdempotency } from './middleware/idempotency.ts';
import { createRateLimiter } from './middleware/rate-limit.ts';
import { createCloudinaryStorage } from './storage/cloudinary-storage.ts';

const env = loadEnvOrExit();
const logger = createLogger(env);
const redis = await connectServicesOrExit(env, logger);

const queues = createQueues({ connection: redis, logger });
const storage = createCloudinaryStorage(env);
const auth = createAuth(env);

const app = createApp({
  env,
  logger,
  ai: createAi(env, logger),
  auth,
  rateLimiter: createRateLimiter({ redis, logger }),
  idempotency: createIdempotency({ redis, logger }),
  storage,
  queues,
  isReady: () => isDbReady() && redis.status === 'ready',
});
const server = createServer(app);
server.requestTimeout = 30_000;
server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'api listening'));

const jobs = env.RUN_WORKER_IN_PROCESS
  ? await runJobs({ env, logger, queues, storage, auth })
  : null;
if (jobs) logger.info('worker running inside the api');

const shutdown = createShutdown({
  finishWork: () => Promise.all([drain(server), jobs?.finish()]),
  closeResources: async () => {
    await queues.close();
    await Promise.all([closeRedis(redis), jobs?.disconnect(), disconnectDb()]);
  },
  logger,
  exit: (code) => process.exit(code),
});
process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
