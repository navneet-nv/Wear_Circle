import { Router } from 'express';
import { z } from 'zod';
import type { Env } from '../../config/env.ts';
import type { RateLimiter } from '../../middleware/rate-limit.ts';
import { currentUser } from '../../middleware/require-user.ts';
import { validate } from '../../middleware/validate.ts';
import { newPhotoId } from '../../storage/photo-ids.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';

const UPLOADS_PER_DAY = 60;

type UploadRouterDependencies = { env: Env; storage: PhotoStorage; rateLimiter: RateLimiter };

export function createUploadRouter(dependencies: UploadRouterDependencies): Router {
  const { env, storage, rateLimiter } = dependencies;
  const router = Router();

  router.post(
    '/uploads/signature',
    validate({ body: z.strictObject({}) }),
    rateLimiter.dailyQuota('uploads', UPLOADS_PER_DAY, 'photo uploads'),
    (req, res) => {
      res.json(storage.signUpload(newPhotoId(env.APP_ENV, currentUser(req).id)));
    },
  );
  return router;
}
