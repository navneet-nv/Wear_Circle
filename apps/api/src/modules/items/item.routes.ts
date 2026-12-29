import { Router } from 'express';
import type { Idempotency } from '../../middleware/idempotency.ts';
import type { RateLimiter } from '../../middleware/rate-limit.ts';
import { validate } from '../../middleware/validate.ts';
import { createItemController, itemSchemas } from './item.controller.ts';
import type { ItemService } from './item.service.ts';

const REANALYSES_PER_DAY = 20;

type ItemRouterDependencies = {
  items: ItemService;
  idempotency: Idempotency;
  rateLimiter: Pick<RateLimiter, 'dailyQuota'>;
};

export function createItemRouter(dependencies: ItemRouterDependencies): Router {
  const { items, idempotency, rateLimiter } = dependencies;
  const controller = createItemController(items);
  const router = Router();

  router.post('/items', validate(itemSchemas.create), idempotency('items'), controller.create);
  router.get('/items', validate(itemSchemas.list), controller.list);
  // Both before /items/:id, which would read their names as an ID
  router.get('/items/deleted', controller.listDeleted);
  router.get('/items/summary', controller.summarise);
  router.get('/items/:id', validate(itemSchemas.one), controller.get);
  router.patch('/items/:id', validate(itemSchemas.update), controller.update);
  router.delete('/items/:id', validate(itemSchemas.one), controller.remove);
  router.post('/items/:id/restore', validate(itemSchemas.one), controller.restore);
  router.post(
    '/items/:id/reanalyse',
    validate(itemSchemas.reanalyse),
    rateLimiter.dailyQuota('reanalyse', REANALYSES_PER_DAY, 'new analyses'),
    controller.reanalyse,
  );
  return router;
}
