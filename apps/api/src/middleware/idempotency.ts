import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { AppError, badRequest, conflict, unavailable } from '../lib/errors.ts';
import type { Logger } from '../lib/logger.ts';
import { currentUser } from './require-user.ts';

const KEEP_RESULT_SECONDS = 24 * 60 * 60;
// Longer than any request may take, so a crashed request frees its key soon after
const RUNNING_SECONDS = 60;

const KeySchema = z.string().regex(/^[\w-]{8,100}$/);
const RecordSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('running'), bodyHash: z.string() }),
  z.object({
    state: z.literal('done'),
    bodyHash: z.string(),
    status: z.number(),
    body: z.unknown(),
  }),
]);
type IdempotencyRecord = z.infer<typeof RecordSchema>;

/** Makes a route safe to repeat: the same Idempotency-Key returns the first result for 24 h. */
export type Idempotency = (scope: string) => RequestHandler;

type IdempotencyOptions = { redis: Redis; logger: Logger; prefix?: string };

export function createIdempotency(options: IdempotencyOptions): Idempotency {
  const { redis, logger, prefix = 'wearcircle' } = options;

  async function claim(key: string, bodyHash: string): Promise<IdempotencyRecord | 'claimed'> {
    const running: IdempotencyRecord = { state: 'running', bodyHash };
    const won = await redis.set(key, JSON.stringify(running), 'EX', RUNNING_SECONDS, 'NX');
    if (won) return 'claimed';
    const stored = await redis.get(key);
    // It expired between the two commands: report it as running, and the client tries again
    return stored ? RecordSchema.parse(JSON.parse(stored)) : running;
  }

  return (scope) => async (req, res, next) => {
    const header = req.get('idempotency-key');
    if (header === undefined) {
      next();
      return;
    }
    const parsed = KeySchema.safeParse(header);
    if (!parsed.success) throw badRequest('The Idempotency-Key header is not valid. Use a UUID.');

    const key = `${prefix}:idempotency:${scope}:${currentUser(req).id}:${parsed.data}`;
    const bodyHash = createHash('sha256')
      .update(JSON.stringify(req.body ?? null))
      .digest('hex');

    let record: IdempotencyRecord | 'claimed';
    try {
      record = await claim(key, bodyHash);
    } catch (error) {
      logger.error({ err: error, requestId: req.requestId }, 'idempotency check failed');
      throw unavailable('This is not available right now. Please try again in a few minutes.');
    }

    if (record !== 'claimed') {
      if (record.bodyHash !== bodyHash) {
        throw new AppError({
          status: 422,
          code: 'idempotency-key-reused',
          title: 'Idempotency key reused',
          detail: 'This Idempotency-Key was already used for a different request.',
        });
      }
      if (record.state === 'running') {
        throw conflict('request-in-progress', 'This request is already being processed.', 1);
      }
      res.status(record.status).setHeader('Idempotent-Replayed', 'true').json(record.body);
      return;
    }

    let saved = false;
    const sendJson = res.json.bind(res);
    res.json = (body: unknown) => {
      saved = true;
      const done: IdempotencyRecord = { state: 'done', bodyHash, status: res.statusCode, body };
      // Saved before sending: once the client has seen a result, a repeat must get the same one
      redis
        .set(key, JSON.stringify(done), 'EX', KEEP_RESULT_SECONDS)
        .catch((error: unknown) => logger.error({ err: error }, 'idempotency save failed'))
        .finally(() => sendJson(body));
      return res;
    };
    // Errors do not go through res.json. Freeing the key lets the client try again.
    res.on('finish', () => {
      if (saved) return;
      redis
        .del(key)
        .catch((error: unknown) => logger.error({ err: error }, 'idempotency release failed'));
    });
    next();
  };
}
