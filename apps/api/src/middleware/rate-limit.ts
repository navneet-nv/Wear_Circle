import type { RequestHandler } from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import type { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { tooMany, unavailable } from '../lib/errors.ts';
import type { Logger } from '../lib/logger.ts';
import { currentUser } from './require-user.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
// India has no daylight saving time, so the offset never changes
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type RateLimiter = {
  /**
   * General protection against floods, before anybody is signed in. A whole hostel can share one
   * address, so it has to be generous. Lets requests through if Redis is down, so the app stays
   * usable.
   */
  limitPerIp(max: number, windowMs: number): RequestHandler;
  /** The same for one signed-in user, either for everything or for requests that change something. */
  limitPerUser(kind: 'all' | 'writes', max: number, windowMs: number): RequestHandler;
  /**
   * Protects paid services. Refuses if Redis is down, so costs can never run away. `what` is named
   * in the message: "You have used all 20 outfit ideas for today."
   */
  dailyQuota(key: string, max: number, what?: string): RequestHandler;
};

/** The calendar day in India and when it ends. */
export function istDay(now: Date): { day: string; endsAt: Date } {
  const dayNumber = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS);
  return {
    day: new Date(dayNumber * DAY_MS).toISOString().slice(0, 10),
    endsAt: new Date((dayNumber + 1) * DAY_MS - IST_OFFSET_MS),
  };
}

type RateLimiterOptions = { redis: Redis; logger: Logger; prefix?: string; now?: () => Date };

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { redis, logger, prefix = 'wearcircle', now = () => new Date() } = options;

  async function countUse(key: string, expiresAt: Date): Promise<number> {
    // One transaction, so a crash can never leave a counter that does not expire
    const results = await redis.multi().incr(key).pexpireat(key, expiresAt.getTime()).exec();
    const [error, count] = results?.[0] ?? [];
    if (error) throw error;
    if (typeof count !== 'number') throw new Error('Redis returned no count');
    return count;
  }

  const limit = (name: string, max: number, windowMs: number, options: Partial<Options> = {}) =>
    rateLimit({
      windowMs,
      limit: max,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      passOnStoreError: true,
      store: new RedisStore({
        prefix: `${prefix}:${name}:${max}:${windowMs}:`,
        sendCommand: (command: string, ...args: string[]) =>
          redis.call(command, ...args) as Promise<RedisReply>,
      }),
      handler: (_req, _res, next) => next(tooMany()),
      ...options,
    });

  return {
    limitPerIp: (max, windowMs) => limit('ip', max, windowMs),

    limitPerUser: (kind, max, windowMs) =>
      limit(`user-${kind}`, max, windowMs, {
        keyGenerator: (req) => currentUser(req).id,
        skip: ({ method }) => kind === 'writes' && (method === 'GET' || method === 'HEAD'),
      }),

    dailyQuota(key, max, what) {
      return async (req, _res, next) => {
        const userId = currentUser(req).id;
        const { day, endsAt } = istDay(now());
        let count: number;
        try {
          count = await countUse(`${prefix}:quota:${key}:${userId}:${day}`, endsAt);
        } catch (error) {
          logger.error({ err: error, requestId: req.requestId, quota: key }, 'quota check failed');
          throw unavailable('This is not available right now. Please try again in a few minutes.');
        }
        if (count > max) {
          const seconds = Math.ceil((endsAt.getTime() - now().getTime()) / 1000);
          const used = what ? `${max} ${what}` : max;
          throw tooMany(`You have used all ${used} for today. This resets at midnight.`, seconds);
        }
        next();
      };
    },
  };
}
