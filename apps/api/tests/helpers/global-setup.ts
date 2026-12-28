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
// A MongoDB that is already running, for computers that refuse to start the downloaded one. Every
// test file uses a database of its own and drops it afterwards.
const MONGODB_URI = process.env['TEST_MONGODB_URI'];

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

async function startMongo(): Promise<{ uri: string; stop: () => Promise<unknown> }> {
  if (MONGODB_URI) return { uri: MONGODB_URI, stop: () => Promise.resolve() };
  try {
    const mongo = await MongoMemoryServer.create();
    return { uri: mongo.getUri(), stop: () => mongo.stop() };
  } catch (error) {
    const message =
      'The test MongoDB could not start; Windows Smart App Control may block it. ' +
      'To use the one from Docker, set TEST_MONGODB_URI=mongodb://localhost:27017';
    throw new Error(message, { cause: error });
  }
}

export default async function setup(project: TestProject) {
  await assertRedisIsRunning();
  const mongo = await startMongo();
  project.provide('mongoUri', mongo.uri);
  project.provide('redisUrl', REDIS_URL);
  return mongo.stop;
}
