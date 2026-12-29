import { randomUUID } from 'node:crypto';
import {
  ItemSchema,
  MAX_PHOTO_BYTES,
  MeSchema,
  UploadSignatureSchema,
  type UploadSignature,
} from '@wearcircle/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../src/lib/logger.ts';
import { createIdempotency } from '../src/middleware/idempotency.ts';
import { createRateLimiter } from '../src/middleware/rate-limit.ts';
import { ItemModel } from '../src/modules/items/item.model.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { createCloudinaryStorage } from '../src/storage/cloudinary-storage.ts';
import type { StoredPhoto } from '../src/storage/photo-storage.ts';
import { testApp, validEnv } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { useTestRedis } from './helpers/test-redis.ts';

useTestDb();
const { redis, prefix } = useTestRedis();
const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });

const storedPhoto = (publicId: string): StoredPhoto => ({
  publicId,
  secureUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/ORIGINAL.jpg',
  width: 800,
  height: 1000,
  bytes: 200_000,
  format: 'jpg',
});
const findPhoto = vi.fn((publicId: string): Promise<StoredPhoto | null> =>
  Promise.resolve(storedPhoto(publicId)),
);
const addJob = vi.fn(() => Promise.resolve());
beforeEach(() => vi.clearAllMocks());

const app = testApp(
  {},
  {
    rateLimiter: createRateLimiter({ redis, logger, prefix }),
    idempotency: createIdempotency({ redis, logger, prefix }),
    storage: { ...createCloudinaryStorage(validEnv), findPhoto },
    queues: { add: addJob },
  },
);

const sign = (user: string) =>
  request(app).post('/api/v1/uploads/signature').set('x-test-user', user).send({});
async function signed(user: string): Promise<UploadSignature> {
  return UploadSignatureSchema.parse((await sign(user)).body);
}
function register(user: string, publicId: string, key?: string) {
  const call = request(app).post('/api/v1/items').set('x-test-user', user);
  if (key) call.set('Idempotency-Key', key);
  return call.send({ publicId });
}
const userId = async (user: string) =>
  MeSchema.parse((await request(app).get('/api/v1/me').set('x-test-user', user)).body).id;

describe('POST /uploads/signature', () => {
  it('is 401 without auth and 400 with unexpected fields', async () => {
    expect((await request(app).post('/api/v1/uploads/signature').send({})).status).toBe(401);
    const res = await request(app)
      .post('/api/v1/uploads/signature')
      .set('x-test-user', 'user_a')
      .send({ folder: 'wearwise/test/users/someone-else' });
    expect(res.status).toBe(400);
  });

  it("allows one new photo in the user's own folder", async () => {
    const first = await signed('user_a');
    const second = await signed('user_a');
    const folder = `wearwise/dev/users/${await userId('user_a')}/`;
    expect(first.publicId.startsWith(folder)).toBe(true);
    expect(first.fields['public_id']).toBe(first.publicId);
    expect(second.publicId).not.toBe(first.publicId);
  });

  it('stops after 60 a day', async () => {
    const all = await Promise.all(Array.from({ length: 62 }, () => sign('user_quota')));
    expect(all.filter((res) => res.status === 200)).toHaveLength(60);
    expect(all.filter((res) => res.status === 429)).toHaveLength(2);
  });
});

describe('POST /items', () => {
  it('is 401 without auth and 400 for an invalid body', async () => {
    expect((await request(app).post('/api/v1/items').send({ publicId: 'x' })).status).toBe(401);
    const res = await request(app)
      .post('/api/v1/items')
      .set('x-test-user', 'user_a')
      .send({ publicId: 'x', userId: 'someone-else' });
    expect(res.status).toBe(400);
  });

  it('creates a processing item and starts its analysis', async () => {
    const { publicId } = await signed('user_a');
    const res = await register('user_a', publicId);
    expect(res.status).toBe(202);
    const item = ItemSchema.parse(res.body);
    expect(item).toMatchObject({ status: 'processing', attributes: null });
    expect(addJob).toHaveBeenCalledExactlyOnceWith(
      'item-analysis',
      { userId: await userId('user_a'), itemId: item.id },
      { jobId: `create-${item.id}` },
    );
  });

  it('never shows the original photo URL', async () => {
    const { publicId } = await signed('user_a');
    const res = await register('user_a', publicId);
    expect(res.text).not.toContain('ORIGINAL');
    expect(res.text).not.toContain('secureUrl');
  });

  it("answers 404 for another user's photo, without looking it up", async () => {
    const { publicId } = await signed('user_b');
    const res = await register('user_a', publicId);
    expect(res.status).toBe(404);
    expect(findPhoto).not.toHaveBeenCalled();
    expect(await ItemModel.countDocuments()).toBe(0);
  });

  it('is not fooled by a path that starts in the own folder', async () => {
    const own = (await signed('user_a')).publicId;
    const other = (await signed('user_b')).publicId;
    const folder = own.slice(0, own.lastIndexOf('/'));
    const tricks = [
      `${folder}/../${other.split('/').slice(3).join('/')}`,
      `${own}/x`,
      `${folder}/`,
    ];
    for (const trick of tricks) expect((await register('user_a', trick)).status).toBe(404);
  });

  it('is 404 when the photo was never uploaded and 400 when it is too large', async () => {
    const { publicId } = await signed('user_a');
    findPhoto.mockResolvedValueOnce(null);
    expect((await register('user_a', publicId)).status).toBe(404);
    findPhoto.mockResolvedValueOnce({ ...storedPhoto(publicId), bytes: MAX_PHOTO_BYTES + 1 });
    expect((await register('user_a', publicId)).status).toBe(400);
    expect(await ItemModel.countDocuments()).toBe(0);
  });

  it('returns the same item for a repeated Idempotency-Key', async () => {
    const { publicId } = await signed('user_a');
    const key = randomUUID();
    const first = await register('user_a', publicId, key);
    const second = await register('user_a', publicId, key);
    expect(second.status).toBe(202);
    expect(second.body).toEqual(first.body);
    expect(addJob).toHaveBeenCalledTimes(1);
    expect(await ItemModel.countDocuments()).toBe(1);
  });

  it('makes one item from parallel requests without a key', async () => {
    const { publicId } = await signed('user_a');
    const all = await Promise.all(Array.from({ length: 5 }, () => register('user_a', publicId)));
    expect(all.map((res) => res.status)).toEqual([202, 202, 202, 202, 202]);
    expect(new Set(all.map((res) => ItemSchema.parse(res.body).id)).size).toBe(1);
    expect(await ItemModel.countDocuments()).toBe(1);
  });

  it('repairs an item whose job could not be queued', async () => {
    const { publicId } = await signed('user_a');
    addJob.mockRejectedValueOnce(new Error('redis is down'));
    expect((await register('user_a', publicId)).status).toBe(500);
    expect((await register('user_a', publicId)).status).toBe(202);
    expect(addJob).toHaveBeenCalledTimes(2);
    expect(await ItemModel.countDocuments()).toBe(1);
  });

  it('does not reuse the photo of a deleted item', async () => {
    const { publicId } = await signed('user_a');
    const item = ItemSchema.parse((await register('user_a', publicId)).body);
    await itemRepo.softDelete(await userId('user_a'), item.id);
    expect((await register('user_a', publicId)).status).toBe(409);
  });

  it('is 409 once the wardrobe holds 500 items', async () => {
    const id = await userId('user_a');
    await ItemModel.insertMany(
      Array.from({ length: 500 }, (_, i) => ({ userId: id, image: storedPhoto(`full/${i}`) })),
    );
    const { publicId } = await signed('user_a');
    const res = await register('user_a', publicId);
    expect(res.status).toBe(409);
    expect(res.text).toContain('wardrobe is full');
  });
});
