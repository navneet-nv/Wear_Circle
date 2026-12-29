import {
  FindSwapsSchema,
  ListRecommendationsQuerySchema,
  OutfitParamsSchema,
  RecommendationParamsSchema,
  RecommendRequestSchema,
  SendFeedbackSchema,
  SwapSchema,
} from '@wearcircle/shared';
import type { RequestHandler } from 'express';
import { currentUser } from '../../middleware/require-user.ts';
import { validated } from '../../middleware/validate.ts';
import type { RecommendationService } from './recommendation.service.ts';

export const recommendationSchemas = {
  create: { body: RecommendRequestSchema },
  list: { query: ListRecommendationsQuerySchema },
  one: { params: RecommendationParamsSchema },
  feedback: { params: RecommendationParamsSchema, body: SendFeedbackSchema },
  findSwaps: { params: OutfitParamsSchema, body: FindSwapsSchema },
  swap: { params: OutfitParamsSchema, body: SwapSchema },
};

type RecommendationAction =
  'requireWardrobe' | 'create' | 'list' | 'get' | 'sendFeedback' | 'findSwaps' | 'swap';

export function createRecommendationController(
  recommendations: RecommendationService,
): Record<RecommendationAction, RequestHandler> {
  return {
    async requireWardrobe(req, _res, next) {
      await recommendations.requireWardrobe(currentUser(req).id);
      next();
    },
    async create(req, res) {
      const { body } = validated(req, recommendationSchemas.create);
      const { requestId } = req;
      res
        .status(201)
        .json(await recommendations.recommend(currentUser(req).id, body, { requestId }));
    },
    async list(req, res) {
      const { query } = validated(req, recommendationSchemas.list);
      res.json(await recommendations.list(currentUser(req).id, query));
    },
    async get(req, res) {
      const { params } = validated(req, recommendationSchemas.one);
      res.json(await recommendations.get(currentUser(req).id, params.id));
    },
    async sendFeedback(req, res) {
      const { params, body } = validated(req, recommendationSchemas.feedback);
      res.json(await recommendations.sendFeedback(currentUser(req).id, params.id, body));
    },
    async findSwaps(req, res) {
      const { params, body } = validated(req, recommendationSchemas.findSwaps);
      res.json(await recommendations.findSwaps(currentUser(req).id, params, body.replace));
    },
    async swap(req, res) {
      const { params, body } = validated(req, recommendationSchemas.swap);
      res.json(await recommendations.swap(currentUser(req).id, params, body));
    },
  };
}
