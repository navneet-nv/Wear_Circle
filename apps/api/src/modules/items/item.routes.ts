import { CreateItemSchema } from '@wearwise/shared';
import { Router } from 'express';
import type { Idempotency } from '../../middleware/idempotency.ts';
import { currentUser } from '../../middleware/require-user.ts';
import { validate, validated } from '../../middleware/validate.ts';
import type { ItemService } from './item.service.ts';

const createSchemas = { body: CreateItemSchema };

type ItemRouterDependencies = { items: ItemService; idempotency: Idempotency };

export function createItemRouter({ items, idempotency }: ItemRouterDependencies): Router {
  const router = Router();

  router.post('/items', validate(createSchemas), idempotency('items'), async (req, res) => {
    const { body } = validated(req, createSchemas);
    res.status(202).json(await items.register(currentUser(req).id, body.publicId));
  });
  return router;
}
