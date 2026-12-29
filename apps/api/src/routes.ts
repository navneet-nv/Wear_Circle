import express, { Router } from 'express';
import type { AppDependencies } from './app.ts';
import { createRequireUser } from './middleware/require-user.ts';
import { createAccountRouter } from './modules/account/account.routes.ts';
import { createAccountService } from './modules/account/account.service.ts';
import { createItemRouter } from './modules/items/item.routes.ts';
import { createItemService } from './modules/items/item.service.ts';
import { createRecommendationRouter } from './modules/recommendations/recommendation.routes.ts';
import { createRecommendationService } from './modules/recommendations/recommendation.service.ts';
import { createUploadRouter } from './modules/uploads/upload.routes.ts';
import { createUserRouter } from './modules/users/user.routes.ts';
import { createWearLogRouter } from './modules/wearlogs/wear-log.routes.ts';
import { createWearLogService } from './modules/wearlogs/wear-log.service.ts';

const MINUTE_MS = 60_000;

/**
 * Everything under /api/v1. requireUser comes first, so a new route cannot forget it and
 * anonymous callers cannot make us parse their request bodies.
 */
export function createApiRouter(dependencies: AppDependencies): Router {
  const { auth, idempotency, rateLimiter } = dependencies;
  const router = Router();
  router.use(auth.middleware, createRequireUser(auth));
  // Nobody taps this fast. Adding ten photos at once takes 20 of the writes.
  router.use(rateLimiter.limitPerUser('all', 240, MINUTE_MS));
  router.use(rateLimiter.limitPerUser('writes', 90, MINUTE_MS));
  router.use(express.json({ limit: '100kb' }));
  router.use(createUserRouter());
  router.use(createAccountRouter({ account: createAccountService(dependencies), rateLimiter }));
  router.use(createUploadRouter(dependencies));
  router.use(
    createItemRouter({ items: createItemService(dependencies), idempotency, rateLimiter }),
  );
  router.use(
    createRecommendationRouter({
      recommendations: createRecommendationService(dependencies),
      idempotency,
      rateLimiter,
    }),
  );
  router.use(createWearLogRouter(createWearLogService(dependencies)));
  return router;
}
