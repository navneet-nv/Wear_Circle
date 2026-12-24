import type { Redis } from 'ioredis';
import type { Env } from '../config/env.ts';
import { connectDb } from './db.ts';
import type { Logger } from './logger.ts';
import { connectRedis } from './redis.ts';

/** For entrypoints: connects to MongoDB and Redis, or logs which one failed and stops. */
export async function connectServicesOrExit(env: Env, logger: Logger): Promise<Redis> {
  const [db, redis] = await Promise.allSettled([
    connectDb(env.MONGODB_URI, { autoIndex: env.NODE_ENV !== 'production' }),
    connectRedis(env.REDIS_URL, logger),
  ]);
  if (db.status === 'rejected') logger.fatal({ err: db.reason }, 'could not connect to MongoDB');
  if (redis.status === 'rejected')
    logger.fatal({ err: redis.reason }, 'could not connect to Redis');
  if (db.status === 'rejected' || redis.status === 'rejected') process.exit(1);
  return redis.value;
}
