import { MeSchema, RecommendationSchema, WearLogSchema } from '@wearcircle/shared';
import mongoose from 'mongoose';
import request from 'supertest';
import { expect, it } from 'vitest';
import { createProcessors } from '../src/jobs/processors.ts';
import { parseEnv } from '../src/config/env.ts';
import { createLogger } from '../src/lib/logger.ts';
import { createCloudinaryStorage } from '../src/storage/cloudinary-storage.ts';
import { newPhotoId } from '../src/storage/photo-ids.ts';
import { fakeStylist } from './helpers/fake-stylist.ts';
import { testApp, validEnv } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { newItem, seedWardrobe } from './helpers/test-items.ts';

useTestDb();

const env = parseEnv(validEnv);
const logger = createLogger(env);
const ai = fakeStylist();
const storage = {
  ...createCloudinaryStorage(env),
  deletePhoto: () => Promise.resolve(),
  deleteFolder: () => Promise.resolve(),
  findPhoto: (publicId: string) =>
    Promise.resolve({ publicId, secureUrl: 'x', width: 1, height: 1, bytes: 1, format: 'jpg' }),
};
const app = testApp({}, { ai, storage });
const processors = createProcessors({
  env,
  ai,
  auth: { deleteUser: () => Promise.resolve() },
  storage,
  queues: { add: () => Promise.resolve(), waiting: () => Promise.resolve(0) },
  logger,
});

type Method = 'get' | 'post' | 'patch' | 'delete';
async function call(method: Method, path: string, body?: object): Promise<unknown> {
  const req = request(app)[method](`/api/v1${path}`).set('x-test-user', 'user_a');
  const res = await (body ? req.send(body) : req);
  expect([method, path, res.status < 300]).toEqual([method, path, true]);
  return res.body;
}

type Profiled = { ns: string; op: string; planSummary?: string; command: object };

/** Lets MongoDB write down everything it does, and returns what read a whole collection. */
async function fullScansDuring(work: () => Promise<void>): Promise<string[]> {
  const db = mongoose.connection.db;
  if (!db) throw new Error('not connected');
  await db.command({ profile: 2 });
  try {
    await work();
  } finally {
    await db.command({ profile: 0 });
  }
  const own = { ns: { $not: /system\.profile$/ } };
  const entries = await db.collection<Profiled>('system.profile').find(own).toArray();
  const planned = entries.filter(({ planSummary }) => planSummary !== undefined);
  // Otherwise the test would be happy with a profiler that records nothing
  expect(planned.length).toBeGreaterThan(30);
  await db.collection('system.profile').drop();
  return planned
    .filter(({ planSummary = '' }) => planSummary.includes('COLLSCAN'))
    .map(({ ns, op, command }) => `${op} ${ns.split('.').at(-1)}: ${JSON.stringify(command)}`);
}

it('never reads a whole collection, on any route or in any job', async () => {
  const { id: userId } = MeSchema.parse(await call('get', '/me'));
  const [item = '', other = ''] = await seedWardrobe(userId, [
    { slot: 'top', embedding: [1, 0] },
    { slot: 'top', embedding: [0, 1] },
    { slot: 'bottom', embedding: [1, 1] },
    { slot: 'footwear', embedding: [1, 0] },
  ]);

  const scans = await fullScansDuring(async () => {
    await call('patch', '/me', { name: 'Asha', onboardingCompleted: true });
    const lists = ['', '?slot=top', '?slot=top&color=white&occasion=party', '?q=shirt', '?limit=2'];
    for (const query of lists) await call('get', `/items${query}`);
    for (const path of ['summary', 'deleted', item]) await call('get', `/items/${path}`);
    await call('patch', `/items/${item}`, { attributes: { name: 'Better name' } });
    await call('post', '/items', { publicId: newPhotoId(env.APP_ENV, userId) });

    const answer = RecommendationSchema.parse(
      await call('post', '/recommendations', { text: 'Party' }),
    );
    const base = `/recommendations/${answer.id}`;
    await call('get', base);
    await call('get', '/recommendations');
    await call('post', `${base}/feedback`, { rating: { index: 0, value: 1 }, comment: 'Nice' });
    const top = answer.outfits[0]?.items.find(({ attributes }) => attributes?.slot === 'top')?.id;
    const swap = { replace: top ?? '' };
    await call('post', `${base}/outfits/0/swap`, swap);
    await call('patch', `${base}/outfits/0`, { ...swap, with: top === item ? other : item });
    const worn = { recommendationId: answer.id, outfitIndex: 0 };
    const log = WearLogSchema.parse(await call('post', '/wearlogs', worn));
    // History, ratings and wear counts are read as well when there are some
    await call('post', '/recommendations', { text: 'Another party' });
    await call('get', '/wearlogs');
    await call('delete', `/wearlogs/${log.id}`);
    await call('post', `/items/${other}/reanalyse`);
    await call('delete', `/items/${other}`);
    await call('post', `/items/${other}/restore`);
    await call('get', '/me/export');

    const run = { isLastAttempt: true };
    await processors['item-analysis']?.({ userId, itemId: await newItem(userId) }, run);
    await processors['item-embed']?.({ userId, itemId: item }, run);
    await processors['asset-cleanup']?.({ userId, itemId: item }, run);
    await processors['item-sweep']?.({}, run);
    await call('delete', '/me');
    await processors['account-purge']?.({ userId }, run);
  });
  expect(scans).toEqual([]);
});
