import { Redis } from 'ioredis';
import type { Logger } from './logger.ts';

const CONNECT_TIMEOUT_MS = 5000;

function logErrors(redis: Redis, logger: Logger): Redis {
  // Without a listener, a dropped connection would crash the process. ioredis reconnects itself.
  redis.on('error', (error: Error) => logger.error({ err: error }, 'redis connection error'));
  return redis;
}

/** For requests: a command fails quickly when Redis is down instead of making the user wait. */
export async function connectRedis(url: string, logger: Logger): Promise<Redis> {
  const redis = new Redis(url, {
    lazyConnect: true,
    connectTimeout: CONNECT_TIMEOUT_MS,
    commandTimeout: 2000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  logErrors(redis, logger);
  try {
    await redis.connect();
    return redis;
  } catch (error) {
    redis.disconnect();
    throw error;
  }
}

/** For BullMQ workers: they wait on Redis for a long time, so commands must never time out. */
export function createWorkerRedis(url: string, logger: Logger): Redis {
  const redis = new Redis(url, { connectTimeout: CONNECT_TIMEOUT_MS, maxRetriesPerRequest: null });
  return logErrors(redis, logger);
}

export async function closeRedis(redis: Redis): Promise<void> {
  try {
    await redis.quit();
  } catch {
    // Already disconnected, so there is nothing left to say goodbye to
    redis.disconnect();
  }
}
