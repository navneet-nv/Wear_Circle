import { Router } from 'express';
import type { Idempotency } from '../../middleware/idempotency.ts';
import type { RateLimiter } from '../../middleware/rate-limit.ts';
import { validate } from '../../middleware/validate.ts';
import {
  createRecommendationController,
  recommendationSchemas,
} from './recommendation.controller.ts';
import type { RecommendationService } from './recommendation.service.ts';

const RECOMMENDATIONS_PER_DAY = 20;

type RecommendationRouterDependencies = {
  recommendations: RecommendationService;
  idempotency: Idempotency;
  rateLimiter: Pick<RateLimiter, 'dailyQuota'>;
};

export function createRecommendationRouter(dependencies: RecommendationRouterDependencies): Router {
  const { recommendations, idempotency, rateLimiter } = dependencies;
  const controller = createRecommendationController(recommendations);
  const router = Router();

  router.post(
    '/recommendations',
    validate(recommendationSchemas.create),
    // A double tap gets the first answer. It and an incomplete wardrobe do not use up the quota.
    idempotency('recommendations'),
    controller.requireWardrobe,
    rateLimiter.dailyQuota('recommendations', RECOMMENDATIONS_PER_DAY, 'outfit ideas'),
    controller.create,
  );
  router.get('/recommendations', validate(recommendationSchemas.list), controller.list);
  router.get('/recommendations/:id', validate(recommendationSchemas.one), controller.get);
  router.post(
    '/recommendations/:id/feedback',
    validate(recommendationSchemas.feedback),
    controller.sendFeedback,
  );
  router.post(
    '/recommendations/:id/outfits/:index/swap',
    validate(recommendationSchemas.findSwaps),
    controller.findSwaps,
  );
  router.patch(
    '/recommendations/:id/outfits/:index',
    validate(recommendationSchemas.swap),
    controller.swap,
  );
  return router;
}
