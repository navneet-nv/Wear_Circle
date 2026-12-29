import express from 'express';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.ts';
import type { AuthProvider } from '../../src/auth/auth-provider.ts';
import { parseEnv } from '../../src/config/env.ts';
import { createProcessors } from '../../src/jobs/processors.ts';
import { createQueues, type Queues } from '../../src/jobs/queues.ts';
import { startWorkers } from '../../src/jobs/workers.ts';
import { connectDb } from '../../src/lib/db.ts';
import { createHttpServer } from '../../src/lib/http-server.ts';
import { unauthorized } from '../../src/lib/errors.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { connectRedis, createWorkerRedis } from '../../src/lib/redis.ts';
import { createIdempotency } from '../../src/middleware/idempotency.ts';
import { createRateLimiter } from '../../src/middleware/rate-limit.ts';
import { ItemModel } from '../../src/modules/items/item.model.ts';
import { RecommendationModel } from '../../src/modules/recommendations/recommendation.model.ts';
import { UserModel } from '../../src/modules/users/user.model.ts';
import { WearLogModel } from '../../src/modules/wearlogs/wear-log.model.ts';
import { userFolder } from '../../src/storage/photo-ids.ts';
import { fakeStylist } from './fake-stylist.ts';
import { validEnv } from './test-app.ts';
import { ANALYSES, createFakePhotoHost } from '../e2e/fake-photo-host.ts';

type Options = {
  /** Database and Redis prefix. Everything under this name is deleted at the start. */
  name: `wearcircle-${string}`;
  port: number;
  webOrigin?: string;
  /** A load test comes from one address, which would otherwise be stopped as a flood. */
  withoutAddressLimit?: boolean;
  /** Fills the empty database before the first request. */
  seed?: () => Promise<void>;
};

/**
 * The real API with its database, queues and worker, for tests from the outside. Only what costs
 * money or needs an account is replaced: Clerk, Cloudinary and OpenAI. Never used outside tests:
 * sign-in believes whatever the client says.
 */
export async function startFullStack(options: Options): Promise<void> {
  const { name, port, webOrigin, withoutAddressLimit = false, seed } = options;
  const baseUrl = `http://localhost:${port}`;
  const env = parseEnv({
    ...validEnv,
    ...(webOrigin && { WEB_ORIGIN: webOrigin }),
    LOG_LEVEL: 'warn',
    MONGODB_URI: `mongodb://localhost:27017/${name}`,
    REDIS_URL: 'redis://localhost:6379/15',
  });
  const logger = createLogger(env);

  await connectDb(env.MONGODB_URI, { autoIndex: true });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
  const redis = await connectRedis(env.REDIS_URL, logger);
  const oldKeys = await redis.keys(`${name}:*`);
  if (oldKeys.length > 0) await redis.del(...oldKeys);
  await seed?.();

  /** Accounts that were removed for good. Their sessions stop working, as with Clerk. */
  const removed = new Set<string>();
  const auth: AuthProvider = {
    middleware: (_req, _res, next) => next(),
    getClerkUserId: (req) => /^Bearer e2e:(.+)$/.exec(req.get('authorization') ?? '')?.[1] ?? null,
    fetchProfile: (id) => {
      if (removed.has(id)) return Promise.reject(unauthorized());
      return Promise.resolve({ email: id, name: id.split('@')[0] ?? id });
    },
    deleteUser: (id) => {
      removed.add(id);
      return Promise.resolve();
    },
  };

  const photoHost = createFakePhotoHost(baseUrl);
  const stylist = fakeStylist();
  const ai: typeof stylist = {
    ...stylist,
    analyseImage: async (request) => {
      const kind = new URL(request.imageUrl).searchParams.get('kind') ?? '';
      const answer = await stylist.analyseImage(request);
      return { ...answer, data: request.schema.parse(ANALYSES[kind]) };
    },
  };

  const realQueues = createQueues({ connection: redis, logger, prefix: name });
  const queues: Queues = {
    ...realQueues,
    // Waiting times of a minute and more pass a thousand times faster
    add: (name, data, options) =>
      realQueues.add(name, data, {
        ...options,
        ...(options?.delay !== undefined && { delay: options.delay / 1000 }),
      }),
  };
  startWorkers({
    connection: createWorkerRedis(env.REDIS_URL, logger),
    processors: createProcessors({ env, ai, auth, storage: photoHost.storage, queues, logger }),
    logger,
    concurrency: 5,
    prefix: name,
  });

  const limiter = createRateLimiter({ redis, logger, prefix: name });
  const host = express();
  host.use(photoHost.router);
  /** What is left of a user, so that a test can see that a deleted account is really gone. */
  host.get('/left/:userId', async (req, res) => {
    const { userId } = req.params;
    const [users, items, recommendations, wearLogs] = await Promise.all([
      UserModel.countDocuments({ _id: userId }),
      ItemModel.countDocuments({ userId }),
      RecommendationModel.countDocuments({ userId }),
      WearLogModel.countDocuments({ userId }),
    ]);
    const photos = photoHost.countIn(userFolder(env.APP_ENV, userId));
    res.json({ users, items, recommendations, wearLogs, photos });
  });
  host.use(
    createApp({
      env,
      logger,
      ai,
      auth,
      rateLimiter: {
        ...limiter,
        ...(withoutAddressLimit && { limitPerIp: () => (_req, _res, next) => next() }),
      },
      idempotency: createIdempotency({ redis, logger, prefix: name }),
      storage: photoHost.storage,
      queues,
      isReady: () => true,
    }),
  );
  createHttpServer(host).listen(port, () => logger.warn({ port, name }, 'test api listening'));
}
