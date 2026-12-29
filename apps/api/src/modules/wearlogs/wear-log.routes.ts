import { Router } from 'express';
import { validate } from '../../middleware/validate.ts';
import { createWearLogController, wearLogSchemas } from './wear-log.controller.ts';
import type { WearLogService } from './wear-log.service.ts';

export function createWearLogRouter(wearLogs: WearLogService): Router {
  const controller = createWearLogController(wearLogs);
  const router = Router();
  router.post('/wearlogs', validate(wearLogSchemas.create), controller.create);
  router.get('/wearlogs', validate(wearLogSchemas.list), controller.list);
  router.delete('/wearlogs/:id', validate(wearLogSchemas.one), controller.remove);
  return router;
}
