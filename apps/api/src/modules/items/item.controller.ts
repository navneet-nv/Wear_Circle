import {
  CreateItemSchema,
  ItemParamsSchema,
  ListItemsQuerySchema,
  ReanalyseQuerySchema,
  UpdateItemSchema,
} from '@wearcircle/shared';
import type { RequestHandler } from 'express';
import { currentUser } from '../../middleware/require-user.ts';
import { validated } from '../../middleware/validate.ts';
import type { ItemService } from './item.service.ts';

export const itemSchemas = {
  create: { body: CreateItemSchema },
  list: { query: ListItemsQuerySchema },
  one: { params: ItemParamsSchema },
  update: { params: ItemParamsSchema, body: UpdateItemSchema },
  reanalyse: { params: ItemParamsSchema, query: ReanalyseQuerySchema },
};

type ItemAction =
  | 'create'
  | 'list'
  | 'listDeleted'
  | 'summarise'
  | 'get'
  | 'update'
  | 'reanalyse'
  | 'remove'
  | 'restore';

export function createItemController(items: ItemService): Record<ItemAction, RequestHandler> {
  return {
    async create(req, res) {
      const { body } = validated(req, itemSchemas.create);
      res.status(202).json(await items.register(currentUser(req).id, body.publicId));
    },
    async list(req, res) {
      const { query } = validated(req, itemSchemas.list);
      res.json(await items.list(currentUser(req).id, query));
    },
    async listDeleted(req, res) {
      res.json(await items.listDeleted(currentUser(req).id));
    },
    async summarise(req, res) {
      res.json(await items.summarise(currentUser(req).id));
    },
    async get(req, res) {
      const { params } = validated(req, itemSchemas.one);
      res.json(await items.get(currentUser(req).id, params.id));
    },
    async update(req, res) {
      const { params, body } = validated(req, itemSchemas.update);
      res.json(await items.update(currentUser(req).id, params.id, body));
    },
    async reanalyse(req, res) {
      const { params, query } = validated(req, itemSchemas.reanalyse);
      res.status(202).json(await items.reanalyse(currentUser(req).id, params.id, query));
    },
    async remove(req, res) {
      const { params } = validated(req, itemSchemas.one);
      await items.remove(currentUser(req).id, params.id);
      res.status(204).end();
    },
    async restore(req, res) {
      const { params } = validated(req, itemSchemas.one);
      res.json(await items.restore(currentUser(req).id, params.id));
    },
  };
}
