import cors from 'cors';
import type { Env } from '../config/env.ts';

/** Allows the web app's own origin and, when configured, its Vercel preview URLs. */
export function createCors(env: Pick<Env, 'WEB_ORIGIN' | 'WEB_PREVIEW_ORIGIN_PATTERN'>) {
  const webOrigin = new URL(env.WEB_ORIGIN).origin;
  const preview = env.WEB_PREVIEW_ORIGIN_PATTERN
    ? new RegExp(env.WEB_PREVIEW_ORIGIN_PATTERN)
    : null;

  return cors({
    origin: (origin, callback) => {
      callback(null, origin === webOrigin || (!!origin && !!preview?.test(origin)));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  });
}
