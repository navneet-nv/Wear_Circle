import { randomUUID } from 'node:crypto';
import express from 'express';
import { Redis } from 'ioredis';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { badRequest } from '../src/lib/errors.ts';
import { createLogger } from '../src/lib/logger.ts';
import { createErrorHandler } from '../src/middleware/error-handler.ts';
import { createIdempotency } from '../src/middleware/idempotency.ts';
import { requestId } from '../src/middleware/request-id.ts';
import { useTestRedis } from './helpers/test-redis.ts';

const { redis, prefix } = useTestRedis();
const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

function appWith(work: () => Promise<object>, client: Redis = redis) {
  const app = express();
  app.use(requestId, express.json(), (req, _res, next) => {
    const id = req.get('x-user') ?? 'a';
    req.user = { id, clerkUserId: id };
    next();
  });
  const idempotency = createIdempotency({ redis: client, logger, prefix });
  app.post('/work', idempotency('work'), async (_req, res) => {
    res.status(202).json(await work());
  });
  app.use(createErrorHandler(logger));
  return app;
}

function countingWork() {
  let runs = 0;
  return vi.fn(() => Promise.resolve({ run: (runs += 1) }));
}

const post = (app: express.Express, key: string, body: object = { x: 1 }, user = 'a') =>
  request(app).post('/work').set('Idempotency-Key', key).set('x-user', user).send(body);

describe('idempotency', () => {
  it('runs once and replays the first result', async () => {
    const work = countingWork();
    const app = appWith(work);
    const key = randomUUID();
    const first = await post(app, key);
    const second = await post(app, key);
    expect([first.status, second.status]).toEqual([202, 202]);
    expect(second.body).toEqual(first.body);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('runs once for a double tap, and tells the second tap to wait', async () => {
    let finish: (value: object) => void = () => undefined;
    const work = vi.fn(() => new Promise<object>((resolve) => (finish = resolve)));
    const app = appWith(work);
    const key = randomUUID();
    const first = post(app, key).then((res) => res);
    await vi.waitFor(() => expect(work).toHaveBeenCalled());

    const second = await post(app, key);
    expect(second.status).toBe(409);
    expect(second.headers['retry-after']).toBe('1');
    finish({ ok: true });
    expect((await first).status).toBe(202);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('lets a failed request be tried again with the same key', async () => {
    const work = countingWork();
    work.mockRejectedValueOnce(badRequest('temporary'));
    const app = appWith(work);
    const key = randomUUID();
    expect((await post(app, key)).status).toBe(400);
    await vi.waitFor(async () => expect((await post(app, key)).status).toBe(202));
  });

  it('keeps users apart, even with the same key', async () => {
    const app = appWith(countingWork());
    const key = randomUUID();
    const a = await post(app, key, { x: 1 }, 'a');
    const b = await post(app, key, { x: 1 }, 'b');
    expect(b.body).not.toEqual(a.body);
  });

  it('refuses a key that was used for a different request', async () => {
    const app = appWith(countingWork());
    const key = randomUUID();
    await post(app, key, { x: 1 });
    expect((await post(app, key, { x: 2 })).status).toBe(422);
  });

  it('is 400 for an invalid key and does nothing without one', async () => {
    const work = countingWork();
    const app = appWith(work);
    expect((await post(app, 'a b')).status).toBe(400);
    await request(app).post('/work').send({});
    await request(app).post('/work').send({});
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('is 503 when Redis is down, instead of risking a double run', async () => {
    const dead = new Redis({
      lazyConnect: true,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    dead.on('error', () => undefined);
    dead.disconnect();
    const work = countingWork();
    expect((await post(appWith(work, dead), randomUUID())).status).toBe(503);
    expect(work).not.toHaveBeenCalled();
  });
});
