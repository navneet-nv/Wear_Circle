import { createAi } from '../../src/ai/index.ts';
import { createApp, type AppDependencies } from '../../src/app.ts';
import { createAuth } from '../../src/auth/index.ts';
import { parseEnv, type Env } from '../../src/config/env.ts';
import { createLogger } from '../../src/lib/logger.ts';
import type { RateLimiter } from '../../src/middleware/rate-limit.ts';
import { createCloudinaryStorage } from '../../src/storage/cloudinary-storage.ts';

export const validEnv = {
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:5173',
  LOG_LEVEL: 'silent',
  MONGODB_URI: 'mongodb://localhost:27017/unused',
  // Fake keys: the publishable key only has to be well formed
  CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from('example.clerk.accounts.dev$').toString('base64')}`,
  CLERK_SECRET_KEY: 'sk_test_fake',
  REDIS_URL: 'redis://localhost:6379',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: '123',
  CLOUDINARY_API_SECRET: 'cloudinary-secret',
  OPENAI_API_KEY: 'sk-fake',
  AI_VISION_MODEL: 'vision-model',
  AI_TEXT_MODEL: 'text-model',
  AI_EMBEDDING_MODEL: 'embedding-model',
};

// Rate limits have their own tests; everywhere else they would only add a Redis dependency
const noLimits: RateLimiter = {
  limitPerIp: () => (_req, _res, next) => next(),
  limitPerUser: () => (_req, _res, next) => next(),
  dailyQuota: () => (_req, _res, next) => next(),
};

export function testApp(overrides: Partial<Env> = {}, deps: Partial<AppDependencies> = {}) {
  const env = { ...parseEnv(validEnv), ...overrides };
  const logger = createLogger(env);
  return createApp({
    env,
    logger,
    ai: createAi(env, logger),
    auth: createAuth(env),
    rateLimiter: noLimits,
    idempotency: () => (_req, _res, next) => next(),
    storage: createCloudinaryStorage(env),
    queues: { add: () => Promise.resolve() },
    isReady: () => true,
    ...deps,
  });
}
