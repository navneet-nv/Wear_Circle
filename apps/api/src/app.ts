import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { AuthProvider } from './auth/auth-provider.ts';
import type { Env } from './config/env.ts';
import type { Logger } from './lib/logger.ts';
import type { RateLimiter } from './middleware/rate-limit.ts';
import { createCors } from './middleware/cors.ts';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.ts';
import { requestId } from './middleware/request-id.ts';
import { createHealthRouter } from './modules/health/health.routes.ts';
import { createApiRouter } from './routes.ts';

export type AppDependencies = {
  env: Env;
  logger: Logger;
  auth: AuthProvider;
  rateLimiter: RateLimiter;
  isReady: () => boolean;
};

/** Builds the app without listening, so tests can call it directly. */
export function createApp({ env, logger, auth, rateLimiter, isReady }: AppDependencies): Express {
  const app = express();
  // Render puts exactly one proxy in front of us; trust only that hop for the client IP
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => String(res.getHeader('X-Request-Id')),
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
      serializers: {
        // Method and path only: query strings, bodies and headers can hold private data
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          path: req.url.split('?')[0],
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );
  app.use(createCors(env));
  app.use(createHealthRouter(isReady));
  app.use('/api/v1', rateLimiter.limitPerIp(300, 60_000), createApiRouter(auth));
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
