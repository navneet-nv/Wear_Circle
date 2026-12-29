import express from 'express';
import { Redis } from 'ioredis';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/lib/logger.ts';
import { createErrorHandler } from '../src/middleware/error-handler.ts';
import { createRateLimiter, istDay } from '../src/middleware/rate-limit.ts';
import { requestId } from '../src/middleware/request-id.ts';
import { useTestRedis } from './helpers/test-redis.ts';

const { redis, prefix } = useTestRedis();
const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

function deadRedis(): Redis {
  const dead = new Redis({
    lazyConnect: true,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  });
  dead.on('error', () => undefined);
  dead.disconnect();
  return dead;
}

/**
 * GET /quota allows 3 a day per user; GET /limited allows 2 a minute per IP. /mine allows 3 a minute
 * per user, of which 2 may change something.
 */
function limitedApp(options: { redis?: Redis; now?: () => Date; scope: string }) {
  const limiter = createRateLimiter({
    redis: options.redis ?? redis,
    logger,
    prefix: `${prefix}:${options.scope}`,
    ...(options.now && { now: options.now }),
  });
  const app = express();
  app.use(requestId, (req, _res, next) => {
    const id = req.get('x-user');
    if (id) req.user = { id, clerkUserId: id };
    next();
  });
  app.get('/quota', limiter.dailyQuota('test', 3), (_req, res) => res.json({}));
  app.get('/limited', limiter.limitPerIp(2, 60_000), (_req, res) => res.json({}));
  app.use('/mine', limiter.limitPerUser('all', 3, 60_000));
  app.use('/mine', limiter.limitPerUser('writes', 2, 60_000));
  app.use('/mine', (_req, res) => res.json({}));
  app.use(createErrorHandler(logger));
  return app;
}
const useQuota = (app: express.Express, user: string) =>
  request(app).get('/quota').set('x-user', user);

describe('istDay', () => {
  it.each([
    ['2026-12-25T18:29:59.999Z', '2026-12-25', '2026-12-25T18:30:00.000Z'],
    ['2026-12-25T18:30:00.000Z', '2026-12-26', '2026-12-26T18:30:00.000Z'],
    ['2026-12-31T20:00:00.000Z', '2027-01-01', '2027-01-01T18:30:00.000Z'],
  ])('%s is on %s in India', (now, day, endsAt) => {
    expect(istDay(new Date(now))).toEqual({ day, endsAt: new Date(endsAt) });
  });
});

describe('dailyQuota', () => {
  it('answers 429 with Retry-After once the quota is used up, per user', async () => {
    const app = limitedApp({ scope: 'basic' });
    for (let i = 0; i < 3; i++) expect((await useQuota(app, 'a')).status).toBe(200);

    const refused = await useQuota(app, 'a');
    expect(refused.status).toBe(429);
    expect(refused.type).toBe('application/problem+json');
    const wait = Number(refused.headers['retry-after']);
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(24 * 60 * 60);

    expect((await useQuota(app, 'b')).status).toBe(200);
  });

  it('allows exactly the quota when many requests arrive at once', async () => {
    const app = limitedApp({ scope: 'parallel' });
    const all = await Promise.all(Array.from({ length: 20 }, () => useQuota(app, 'a')));
    expect(all.filter((res) => res.status === 200)).toHaveLength(3);
    expect(all.filter((res) => res.status === 429)).toHaveLength(17);
  });

  it('starts again at midnight in India', async () => {
    // Tomorrow, because Redis drops counters whose expiry is already in the past
    const midnight = istDay(new Date(Date.now() + 24 * 60 * 60 * 1000)).endsAt.getTime();
    let now = new Date(midnight - 30_000);
    const app = limitedApp({ scope: 'midnight', now: () => now });
    for (let i = 0; i < 3; i++) await useQuota(app, 'a');
    const refused = await useQuota(app, 'a');
    expect(refused.status).toBe(429);
    expect(refused.headers['retry-after']).toBe('30');

    now = new Date(midnight);
    expect((await useQuota(app, 'a')).status).toBe(200);
  });

  it('leaves no counter behind that never expires', async () => {
    await useQuota(limitedApp({ scope: 'expiry' }), 'a');
    const [key] = await redis.keys(`${prefix}:expiry:quota:*`);
    expect(await redis.pttl(key ?? '')).toBeGreaterThan(0);
  });

  it('refuses when Redis is down, so costs cannot run away', async () => {
    const res = await useQuota(limitedApp({ scope: 'down', redis: deadRedis() }), 'a');
    expect(res.status).toBe(503);
    expect(res.type).toBe('application/problem+json');
  });

  it('is a 401 without a user', async () => {
    const app = limitedApp({ scope: 'anonymous' });
    expect((await request(app).get('/quota')).status).toBe(401);
  });
});

describe('limitPerIp', () => {
  it('answers 429 problem+json with Retry-After', async () => {
    const app = limitedApp({ scope: 'ip' });
    await request(app).get('/limited');
    await request(app).get('/limited');
    const res = await request(app).get('/limited');
    expect(res.status).toBe(429);
    expect(res.type).toBe('application/problem+json');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('lets requests through when Redis is down', async () => {
    const app = limitedApp({ scope: 'ip-down', redis: deadRedis() });
    for (let i = 0; i < 4; i++) expect((await request(app).get('/limited')).status).toBe(200);
  });
});

describe('limitPerUser', () => {
  type Method = 'get' | 'post' | 'delete';
  const call = async (app: express.Express, user: string, method: Method) =>
    (await request(app)[method]('/mine').set('x-user', user)).status;

  it('counts each user alone, although they share one address', async () => {
    const app = limitedApp({ scope: 'user' });
    const statuses = async (user: string) => [
      await call(app, user, 'get'),
      await call(app, user, 'get'),
      await call(app, user, 'get'),
      await call(app, user, 'get'),
    ];
    expect(await statuses('a')).toEqual([200, 200, 200, 429]);
    expect(await statuses('b')).toEqual([200, 200, 200, 429]);
  });

  it('allows fewer requests that change something than requests that read', async () => {
    const app = limitedApp({ scope: 'writes' });
    expect(await call(app, 'a', 'post')).toBe(200);
    expect(await call(app, 'a', 'delete')).toBe(200);
    expect(await call(app, 'a', 'post')).toBe(429);
    expect(await call(app, 'b', 'get')).toBe(200);
  });

  it('lets requests through when Redis is down', async () => {
    const app = limitedApp({ scope: 'user-down', redis: deadRedis() });
    for (let i = 0; i < 5; i++) expect(await call(app, 'a', 'post')).toBe(200);
  });
});
