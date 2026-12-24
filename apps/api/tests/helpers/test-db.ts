import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, inject } from 'vitest';
import { connectDb, disconnectDb } from '../../src/lib/db.ts';

/** Gives a test file its own database, emptied after every test. */
export function useTestDb(): void {
  beforeAll(async () => {
    const uri = new URL(inject('mongoUri'));
    uri.pathname = `/test-${randomUUID()}`;
    await connectDb(uri.toString(), { autoIndex: true });
    // Unique indexes must exist before tests that rely on them
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  });
  afterEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDb();
  });
}
