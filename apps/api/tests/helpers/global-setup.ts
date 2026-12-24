import { Redis } from 'ioredis';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
    redisUrl: string;
  }
}

// Database 15 keeps test keys away from local development, which uses database 0
const REDIS_URL = process.env['TEST_REDIS_URL'] ?? 'redis://localhost:6379/15';

async function assertRedisIsRunning(): Promise<void> {
  const redis = new Redis(REDIS_URL, { lazyConnect: true, retryStrategy: () => null });
  redis.on('error', () => undefined);
  try {
    await redis.connect();
  } catch {
    throw new Error('The API tests need Redis. Start Docker Desktop, then: docker compose up -d');
  } finally {
    redis.disconnect();
  }
}

export default async function setup(project: TestProject) {
  await assertRedisIsRunning();
  const mongo = await MongoMemoryServer.create();
  project.provide('mongoUri', mongo.getUri());
  project.provide('redisUrl', REDIS_URL);
  return () => mongo.stop();
}
