import { createApp, type AppDependencies } from '../../src/app.ts';
import { createAuth } from '../../src/auth/index.ts';
import { parseEnv, type Env } from '../../src/config/env.ts';
import { createLogger } from '../../src/lib/logger.ts';

export const validEnv = {
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:5173',
  LOG_LEVEL: 'silent',
  MONGODB_URI: 'mongodb://localhost:27017/unused',
  // Fake keys: the publishable key only has to be well formed
  CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from('example.clerk.accounts.dev$').toString('base64')}`,
  CLERK_SECRET_KEY: 'sk_test_fake',
};

export function testApp(overrides: Partial<Env> = {}, deps: Partial<AppDependencies> = {}) {
  const env = { ...parseEnv(validEnv), ...overrides };
  return createApp({
    env,
    logger: createLogger(env),
    auth: createAuth(env),
    isReady: () => true,
    ...deps,
  });
}
