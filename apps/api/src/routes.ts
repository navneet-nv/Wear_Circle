import express, { Router } from 'express';
import type { AuthProvider } from './auth/auth-provider.ts';
import { createRequireUser } from './middleware/require-user.ts';
import { createUserRouter } from './modules/users/user.routes.ts';

/**
 * Everything under /api/v1. requireUser comes first, so a new route cannot forget it and
 * anonymous callers cannot make us parse their request bodies.
 */
export function createApiRouter(auth: AuthProvider): Router {
  const router = Router();
  router.use(auth.middleware, createRequireUser(auth));
  router.use(express.json({ limit: '100kb' }));
  router.use(createUserRouter());
  return router;
}
