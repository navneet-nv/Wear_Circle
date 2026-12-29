import {
  CURRENT_POLICY,
  DataExportSchema,
  MeSchema,
  RecommendationSchema,
  WearLogSchema,
} from '@wearcircle/shared';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createProcessors } from '../src/jobs/processors.ts';
import { createFakeProvider } from '../src/ai/fake.ts';
import { parseEnv } from '../src/config/env.ts';
import type { Queues } from '../src/jobs/queues.ts';
import { createLogger } from '../src/lib/logger.ts';
import type { RateLimiter } from '../src/middleware/rate-limit.ts';
import { ItemModel } from '../src/modules/items/item.model.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { RecommendationModel } from '../src/modules/recommendations/recommendation.model.ts';
import { UserModel } from '../src/modules/users/user.model.ts';
import { WearLogModel } from '../src/modules/wearlogs/wear-log.model.ts';
import { createCloudinaryStorage } from '../src/storage/cloudinary-storage.ts';
import { testApp, validEnv } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { newItem, seedWardrobe } from './helpers/test-items.ts';

useTestDb();

const add = vi.fn<Queues['add']>(() => Promise.resolve());
/** The daily limits that requests went through. */
const limits: string[] = [];
const dailyQuota: RateLimiter['dailyQuota'] = (key, max) => (_req, _res, next) => {
  limits.push(`${key}: ${max}`);
  next();
};
const app = testApp(
  {},
  {
    queues: { add },
    rateLimiter: {
      limitPerIp: () => (_req, _res, next) => next(),
      limitPerUser: () => (_req, _res, next) => next(),
      dailyQuota,
    },
  },
);

type Method = 'get' | 'post' | 'patch' | 'delete';
const call = (user: string, method: Method, path: string, body?: object) => {
  const req = request(app)[method](`/api/v1${path}`).set('x-test-user', user);
  return body ? req.send(body) : req;
};
const idOf = async (user: string) => MeSchema.parse((await call(user, 'get', '/me')).body).id;

/** A user who has used everything: clothes, an archived and a deleted item, an answer, a comment. */
async function livedIn(user: string) {
  const userId = await idOf(user);
  const [shirt = ''] = await seedWardrobe(userId, [
    { slot: 'top', name: `Shirt of ${user}`, embedding: [1, 0] },
    { slot: 'bottom', name: `Trousers of ${user}` },
    { slot: 'footwear', name: `Shoes of ${user}` },
    { slot: 'top', name: `Archived by ${user}`, status: 'archived' },
    { slot: 'top', name: `Deleted by ${user}`, deletedAt: new Date() },
  ]);
  const asked = await call(user, 'post', '/recommendations', { text: `Office party of ${user}` });
  const answer = RecommendationSchema.parse(asked.body);
  await call(user, 'post', `/recommendations/${answer.id}/feedback`, {
    rating: { index: 0, value: 1 },
    comment: `Comment of ${user}`,
  });
  const worn = { recommendationId: answer.id, outfitIndex: 0 };
  const log = WearLogSchema.parse((await call(user, 'post', '/wearlogs', worn)).body);
  return { userId, shirt, answer, log };
}

async function countRows(userId: string) {
  const [items, recommendations, wearLogs, users] = await Promise.all([
    ItemModel.countDocuments({ userId }),
    RecommendationModel.countDocuments({ userId }),
    WearLogModel.countDocuments({ userId }),
    UserModel.countDocuments({ _id: userId }),
  ]);
  return { items, recommendations, wearLogs, users };
}
const EVERYTHING = { items: 5, recommendations: 1, wearLogs: 1, users: 1 };
const NOTHING = { items: 0, recommendations: 0, wearLogs: 0, users: 0 };

beforeEach(() => add.mockClear());

describe('consent', () => {
  const agree = (policyVersion: string) =>
    call('user_a', 'patch', '/me', { consent: { policyVersion } });

  it('stores what was agreed to and when, by our own clock', async () => {
    expect(MeSchema.parse((await call('user_a', 'get', '/me')).body).consent).toBeNull();
    const before = Date.now();
    const me = MeSchema.parse((await agree(CURRENT_POLICY)).body);
    expect(me.consent?.policyVersion).toBe(CURRENT_POLICY);
    expect(Date.parse(me.consent?.acceptedAt ?? '')).toBeGreaterThanOrEqual(before);
  });

  it('refuses a version that never existed, and a time from the client', async () => {
    expect((await agree('1999-01-01')).status).toBe(400);
    const forged = { policyVersion: CURRENT_POLICY, acceptedAt: '2020-01-01T00:00:00.000Z' };
    expect((await call('user_a', 'patch', '/me', { consent: forged })).status).toBe(400);
    expect(MeSchema.parse((await call('user_a', 'get', '/me')).body).consent).toBeNull();
  });
});

describe('GET /me/export', () => {
  it('is 401 without auth', async () => {
    expect((await request(app).get('/api/v1/me/export')).status).toBe(401);
  });

  it('has everything we store about the user', async () => {
    const { userId, shirt, answer, log } = await livedIn('user_a');
    const res = await call('user_a', 'get', '/me/export');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');

    const data = DataExportSchema.parse(res.body);
    expect(data.account).toMatchObject({ id: userId, email: 'user_a@example.test' });
    expect(data.items.map(({ attributes }) => attributes?.name).toSorted()).toEqual([
      'Archived by user_a',
      'Deleted by user_a',
      'Shirt of user_a',
      'Shoes of user_a',
      'Trousers of user_a',
    ]);
    expect(data.recommendations).toHaveLength(1);
    expect(data.recommendations[0]).toMatchObject({
      id: answer.id,
      input: { text: 'Office party of user_a' },
      comment: 'Comment of user_a',
    });
    expect(data.recommendations[0]?.outfits[0]).toMatchObject({ rating: 1 });
    expect(data.recommendations[0]?.outfits[0]?.itemIds).toContain(shirt);
    expect(data.wearLogs).toEqual([
      expect.objectContaining({ id: log.id, recommendationId: answer.id, wornOn: log.wornOn }),
    ]);
  });

  it('has nothing of anybody else, and nothing internal', async () => {
    const other = await livedIn('user_b');
    await livedIn('user_a');
    const { text } = await call('user_a', 'get', '/me/export');
    // A wear log holds nothing but IDs, so the IDs have to be looked for as well
    const foreign = ['user_b', other.userId, other.shirt, other.answer.id, other.log.id];
    expect(foreign.filter((value) => text.includes(value))).toEqual([]);
    expect(text).not.toMatch(/embedding|secureUrl|images\.test|clerkUserId|promptVersion/);
  });

  it('works for a new user without any data', async () => {
    const data = DataExportSchema.parse((await call('user_new', 'get', '/me/export')).body);
    expect(data).toMatchObject({ items: [], recommendations: [], wearLogs: [] });
  });

  it('is limited to 3 a day', async () => {
    await idOf('user_a');
    limits.length = 0;
    await call('user_a', 'get', '/me/export');
    expect(limits).toEqual(['export: 3']);
  });
});

describe('DELETE /me', () => {
  it('is 401 without auth', async () => {
    expect((await request(app).delete('/api/v1/me')).status).toBe(401);
  });

  it('closes the account and queues the removal, now and after late uploads', async () => {
    const userId = await idOf('user_a');
    expect((await call('user_a', 'delete', '/me')).status).toBe(202);
    expect((await UserModel.findById(userId).orFail()).deletionRequestedAt).toBeInstanceOf(Date);
    const options = { removeOnComplete: true, removeOnFail: true };
    expect(add.mock.calls).toEqual([
      ['account-purge', { userId }, { ...options, delay: 60_000, jobId: `purge-${userId}-60000` }],
      [
        'account-purge',
        { userId },
        // An upload permission is valid for 60 minutes
        { ...options, delay: 4_200_000, jobId: `purge-${userId}-4200000` },
      ],
    ]);
  });

  it('refuses every route from then on, only for this user', async () => {
    const { answer, shirt, log } = await livedIn('user_a');
    await livedIn('user_b');
    await call('user_a', 'delete', '/me');
    const routes: [Method, string, object?][] = [
      ['get', '/me'],
      ['patch', '/me', { name: 'Back again' }],
      ['get', '/me/export'],
      ['delete', '/me'],
      ['post', '/uploads/signature', {}],
      ['get', '/items'],
      ['get', `/items/${shirt}`],
      ['post', '/recommendations', { text: 'One more party' }],
      ['get', `/recommendations/${answer.id}`],
      ['post', '/wearlogs', { recommendationId: answer.id, outfitIndex: 0 }],
      ['delete', `/wearlogs/${log.id}`],
    ];
    for (const [method, path, body] of routes) {
      const res = await call('user_a', method, path, body);
      expect([path, res.status]).toEqual([path, 403]);
      expect(res.body).toMatchObject({
        type: expect.stringContaining('account-deleted') as string,
      });
    }
    expect((await call('user_b', 'get', '/me')).status).toBe(200);
  });

  it('still closes the account when the queue is down', async () => {
    const userId = await idOf('user_a');
    add.mockRejectedValueOnce(new Error('redis is away'));
    expect((await call('user_a', 'delete', '/me')).status).toBe(202);
    expect((await UserModel.findById(userId).orFail()).deletionRequestedAt).toBeInstanceOf(Date);
  });
});

describe('the removal', () => {
  const env = parseEnv(validEnv);
  const logger = createLogger(env);
  const done: string[] = [];
  const deleteFolder = vi.fn<(folder: string) => Promise<void>>();
  const deleteUser = vi.fn<(clerkUserId: string) => Promise<void>>();
  const processors = createProcessors({
    env,
    ai: createFakeProvider({ dimensions: env.EMBEDDING_DIMS }),
    auth: { deleteUser },
    storage: { ...createCloudinaryStorage(env), deleteFolder },
    queues: { add, waiting: () => Promise.resolve(0) },
    logger,
  });
  const purge = (userId: string) =>
    processors['account-purge']?.({ userId }, { isLastAttempt: false });
  const sweep = () => processors['item-sweep']?.({}, { isLastAttempt: true });

  beforeEach(() => {
    done.length = 0;
    deleteFolder.mockReset().mockImplementation((folder) => {
      done.push(folder);
      return Promise.resolve();
    });
    deleteUser.mockReset().mockImplementation((id) => {
      done.push(id);
      return Promise.resolve();
    });
  });

  it('takes everything of this user and nothing of anybody else', async () => {
    const { userId } = await livedIn('user_a');
    const other = await livedIn('user_b');
    expect(await countRows(userId)).toEqual(EVERYTHING);
    await call('user_a', 'delete', '/me');
    await purge(userId);
    expect(await countRows(userId)).toEqual(NOTHING);
    expect(await countRows(other.userId)).toEqual(EVERYTHING);
    // Photos first, the sign-in last, and exactly those of this user
    expect(done).toEqual([`wearwise/dev/users/${userId}`, 'user_a']);
  });

  it('can be repeated, and then finds what arrived late', async () => {
    const { userId } = await livedIn('user_a');
    await call('user_a', 'delete', '/me');
    await purge(userId);
    await newItem(userId);
    await purge(userId);
    expect(await countRows(userId)).toEqual(NOTHING);
    expect(deleteFolder).toHaveBeenCalledTimes(2);
    expect(deleteUser).toHaveBeenCalledOnce();
  });

  it('never touches an account that was not asked to be deleted', async () => {
    const { userId } = await livedIn('user_a');
    await expect(purge(userId)).rejects.toThrow('never asked');
    expect(await countRows(userId)).toEqual(EVERYTHING);
    expect(done).toEqual([]);
  });

  it.each([
    ['photos', deleteFolder],
    ['sign-in', deleteUser],
  ])('goes on where it stopped when the %s could not be removed', async (_what, step) => {
    const { userId } = await livedIn('user_a');
    await call('user_a', 'delete', '/me');
    step.mockRejectedValueOnce(new Error('not now'));
    await expect(purge(userId)).rejects.toThrow('not now');
    // Our record stays, so the account stays closed and the next attempt knows what to do
    expect((await countRows(userId)).users).toBe(1);
    expect((await call('user_a', 'get', '/me')).status).toBe(403);
    await purge(userId);
    expect(await countRows(userId)).toEqual(NOTHING);
    expect(deleteUser).toHaveBeenLastCalledWith('user_a');
  });

  it('is started again by the sweep when the job got lost', async () => {
    const lost = await idOf('user_a');
    const recent = await idOf('user_b');
    await idOf('user_c');
    await UserModel.updateOne({ _id: lost }, { deletionRequestedAt: new Date(Date.now() - 3e5) });
    await UserModel.updateOne({ _id: recent }, { deletionRequestedAt: new Date() });
    await sweep();
    expect(add).toHaveBeenCalledExactlyOnceWith(
      'account-purge',
      { userId: lost },
      { jobId: `purge-${lost}-0`, delay: 0, removeOnComplete: true, removeOnFail: true },
    );
  });

  it('leaves no way for a removed item to come back from a running analysis', async () => {
    const userId = await idOf('user_a');
    const itemId = await newItem(userId);
    await call('user_a', 'delete', '/me');
    await purge(userId);
    await processors['item-analysis']?.({ userId, itemId }, { isLastAttempt: true });
    expect(await itemRepo.findAll(userId)).toEqual([]);
    expect(await ItemModel.countDocuments({ _id: new Types.ObjectId(itemId) })).toBe(0);
  });
});
