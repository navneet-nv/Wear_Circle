import {
  CreateWearLogSchema,
  ListWearLogsQuerySchema,
  WearLogParamsSchema,
} from '@wearcircle/shared';
import type { RequestHandler } from 'express';
import { currentUser } from '../../middleware/require-user.ts';
import { validated } from '../../middleware/validate.ts';
import type { WearLogService } from './wear-log.service.ts';

export const wearLogSchemas = {
  create: { body: CreateWearLogSchema },
  list: { query: ListWearLogsQuerySchema },
  one: { params: WearLogParamsSchema },
};

export function createWearLogController(
  wearLogs: WearLogService,
): Record<'create' | 'list' | 'remove', RequestHandler> {
  return {
    async create(req, res) {
      const { body } = validated(req, wearLogSchemas.create);
      res.status(201).json(await wearLogs.wear(currentUser(req).id, body));
    },
    async list(req, res) {
      const { query } = validated(req, wearLogSchemas.list);
      res.json(await wearLogs.list(currentUser(req).id, query));
    },
    async remove(req, res) {
      const { params } = validated(req, wearLogSchemas.one);
      await wearLogs.remove(currentUser(req).id, params.id);
      res.status(204).end();
    },
  };
}
