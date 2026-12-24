import { Router } from 'express';
import { validate } from '../../middleware/validate.ts';
import { getMe, patchMe, patchMeSchemas } from './user.controller.ts';

export function createUserRouter(): Router {
  const router = Router();
  router.get('/me', getMe);
  router.patch('/me', validate(patchMeSchemas), patchMe);
  return router;
}
