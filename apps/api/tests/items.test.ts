import {
  DeletedItemsSchema,
  ItemPageSchema,
  ItemSchema,
  ItemSummarySchema,
  MeSchema,
  ProblemDetailsSchema,
  type UpdateItem,
} from '@wearcircle/shared';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Queues } from '../src/jobs/queues.ts';
import { createLogger } from '../src/lib/logger.ts';
import { createRateLimiter } from '../src/middleware/rate-limit.ts';
import { ItemModel } from '../src/modules/items/item.model.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { testApp } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { newItem, readyItem, seedWardrobe, stored } from './helpers/test-items.ts';
import { useTestRedis } from './helpers/test-redis.ts';

useTestDb();
const { redis, prefix } = useTestRedis();
const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
const add = vi.fn<Queues['add']>();
const app = testApp(
  {},
  { rateLimiter: createRateLimiter({ redis, logger, prefix }), queues: { add } },
);

type Method = 'get' | 'post' | 'patch' | 'delete';
const call = (user: string | null, method: Method, path: string, body?: object) => {
  const req = request(app)[method](`/api/v1${path}`);
  if (user) req.set('x-test-user', user);
  return body ? req.send(body) : req;
};
const problem = (res: { body: unknown }) => ProblemDetailsSchema.parse(res.body);

const DAY_MS = 24 * 60 * 60 * 1000;
const unknownId = new Types.ObjectId().toString();
let me: string;
beforeEach(async () => {
  add.mockReset().mockResolvedValue();
  me = MeSchema.parse((await call('user_a', 'get', '/me')).body).id;
});

const rename: UpdateItem = { attributes: { name: 'Diwali kurta' } };
const ROUTES: [method: Method, path: (id: string) => string, body?: object][] = [
  ['get', (id) => `/items/${id}`],
  ['patch', (id) => `/items/${id}`, rename],
  ['delete', (id) => `/items/${id}`],
  ['post', (id) => `/items/${id}/restore`],
  ['post', (id) => `/items/${id}/reanalyse`],
];

describe.each(ROUTES)('%s %s', (method, path, body) => {
  it('is 401 without auth and 400 for something that is not an ID', async () => {
    expect((await call(null, method, path(unknownId), body)).status).toBe(401);
    expect((await call('user_a', method, path('abc'), body)).status).toBe(400);
  });

  it("is 404 for another user's item and for one that does not exist, and changes nothing", async () => {
    const live = await readyItem(me);
    const deleted = await readyItem(me);
    await itemRepo.softDelete(me, deleted);
    const before = await Promise.all([live, deleted].map(stored));

    const answers = [];
    for (const id of [live, deleted, unknownId]) {
      const res = await call('user_b', method, path(id), body);
      expect(res.status).toBe(404);
      answers.push(problem(res).detail);
    }
    // The same words each time, so nobody learns which items exist
    expect(new Set(answers).size).toBe(1);
    expect(await Promise.all([live, deleted].map(stored))).toEqual(before);
    expect(add).not.toHaveBeenCalled();
  });
});

describe('GET /items', () => {
  const list = async (query = '') =>
    ItemPageSchema.parse((await call('user_a', 'get', `/items${query}`)).body);
  const ids = async (query = '') => (await list(query)).data.map((item) => item.id);

  it('is 401 without auth and 400 for unknown filters', async () => {
    expect((await call(null, 'get', '/items')).status).toBe(401);
    for (const query of ['slot=hat', 'limit=0', 'limit=61', 'userId=x', 'cursor=broken']) {
      expect((await call('user_a', 'get', `/items?${query}`)).status, query).toBe(400);
    }
  });

  it('is empty at first, and never shows what belongs to others', async () => {
    await readyItem(new Types.ObjectId().toString());
    expect(await list()).toEqual({ data: [], nextCursor: null });
  });

  it('pages from new to old', async () => {
    const [first, second, third] = [await newItem(me), await newItem(me), await newItem(me)];
    const page = await list('?limit=2');
    expect(page.data.map((item) => item.id)).toEqual([third, second]);
    const rest = await list(`?limit=2&cursor=${page.nextCursor}`);
    expect(rest.data.map((item) => item.id)).toEqual([first]);
    expect(rest.nextCursor).toBeNull();
  });

  it('filters, and leaves out archived and deleted items', async () => {
    const kurta = await readyItem(me, 'kurta');
    const shoes = await readyItem(me, 'sneakers');
    const archived = await readyItem(me, 'saree');
    await itemRepo.update(me, archived, { archived: true });
    await itemRepo.softDelete(me, await readyItem(me, 'trousers'));

    expect(await ids()).toEqual([shoes, kurta]);
    expect(await ids('?slot=footwear')).toEqual([shoes]);
    expect(await ids('?color=navy&occasion=wedding')).toEqual([kurta]);
    expect(await ids('?q=embroid')).toEqual([kurta]);
    expect(await ids('?status=archived')).toEqual([archived]);
  });

  it('finds grey clothes in both spellings', async () => {
    const id = await readyItem(me);
    const colors = [{ name: 'light gray', hex: '#c0c0c0', share: 1 }];
    await itemRepo.update(me, id, { attributes: { name: 'Gray kurta', colors } });
    for (const query of ['color=grey', 'color=gray', 'q=grey+kurta']) {
      expect(await ids(`?${query}`), query).toEqual([id]);
    }
    expect(await ids('?color=green')).toEqual([]);
  });

  it('shows resized photos, never the original or the embedding', async () => {
    await readyItem(me);
    const res = await call('user_a', 'get', '/items');
    const [item] = ItemPageSchema.parse(res.body).data;
    expect(item?.thumbUrl).toContain('/c_fill,g_auto,w_400,h_500,f_auto,q_auto/');
    expect(item?.imageUrl).toContain('/c_limit,w_1200,f_auto,q_auto/');
    const widths = item?.thumbSrcSet.split(', ').map((entry) => entry.split(' ')[1]);
    expect(widths).toEqual(['200w', '400w', '600w', '800w']);
    expect(res.text).not.toContain('original');
    expect(res.text).not.toContain('embedding');
  });
});

describe('GET /items/:id', () => {
  it('returns the item', async () => {
    const id = await readyItem(me);
    const item = ItemSchema.parse((await call('user_a', 'get', `/items/${id}`)).body);
    expect(item).toMatchObject({ id, status: 'ready', attributes: { category: 'kurta' } });
  });
});

describe('PATCH /items/:id', () => {
  const patch = (id: string, body: object) => call('user_a', 'patch', `/items/${id}`, body);

  it('saves an edit and refreshes the embedding', async () => {
    const id = await readyItem(me);
    const res = await patch(id, rename);
    expect(res.status).toBe(200);
    expect(ItemSchema.parse(res.body)).toMatchObject({
      status: 'ready',
      attributesSource: 'user_edited',
      attributes: { name: 'Diwali kurta', category: 'kurta' },
    });
    expect(add).toHaveBeenCalledExactlyOnceWith('item-embed', { userId: me, itemId: id });
  });

  it('does not pay for an embedding when only purchase info or the archive changes', async () => {
    const id = await readyItem(me);
    const res = await patch(id, {
      purchase: { priceInr: 1499, store: 'Fabindia' },
      archived: true,
    });
    expect(ItemSchema.parse(res.body)).toMatchObject({
      status: 'archived',
      attributesSource: 'ai',
      purchase: { priceInr: 1499, store: 'Fabindia' },
    });
    expect(add).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', {}],
    ['an unknown field', { status: 'ready' }],
    ['another owner', { userId: unknownId }],
    ['a category without its slot', { attributes: { category: 'jeans' } }],
    ['a category from another slot', { attributes: { slot: 'top', category: 'jeans' } }],
    ['a database operator', { attributes: { name: { $gt: '' } } }],
  ])('is 400 for %s', async (_case, body) => {
    const id = await readyItem(me);
    const before = await stored(id);
    expect((await patch(id, body)).status).toBe(400);
    expect(await stored(id)).toEqual(before);
  });

  it('is 409 while the AI is working and when there is nothing to edit', async () => {
    const processing = await newItem(me);
    const again = await readyItem(me);
    await itemRepo.startAnalysis(me, again, { force: true });
    const failed = await newItem(me);
    await itemRepo.markFailed(me, failed, 'not_clothing');

    for (const id of [processing, again, failed]) {
      const res = await patch(id, rename);
      expect(res.status).toBe(409);
      expect(problem(res).type).toBe('urn:wearcircle:problem:item-not-ready');
    }
    expect((await stored(again)).attributes?.name).toBe('Navy embroidered kurta');
  });
});

describe('POST /items/:id/reanalyse', () => {
  const reanalyse = (id: string, query = '', user = 'user_a') =>
    call(user, 'post', `/items/${id}/reanalyse${query}`);

  it('sends a failed item back to the AI, once however often it is pressed', async () => {
    const id = await newItem(me);
    await itemRepo.markFailed(me, id, 'ai_error');
    for (const res of [await reanalyse(id), await reanalyse(id)]) {
      expect(res.status).toBe(202);
      expect(ItemSchema.parse(res.body)).toMatchObject({
        status: 'processing',
        failureReason: null,
      });
    }
    const job = { userId: me, itemId: id, force: false };
    expect(add).toHaveBeenCalledExactlyOnceWith('item-analysis', job);
  });

  it('replaces edits only with force=true', async () => {
    const id = await readyItem(me);
    await itemRepo.update(me, id, rename);
    const refused = await reanalyse(id);
    expect(refused.status).toBe(409);
    expect(problem(refused).type).toBe('urn:wearcircle:problem:item-edited');
    expect((await stored(id)).status).toBe('ready');

    expect((await reanalyse(id, '?force=true')).status).toBe(202);
    const job = { userId: me, itemId: id, force: true };
    expect(add).toHaveBeenCalledExactlyOnceWith('item-analysis', job);
  });

  it('is 409 for an archived item and 400 for a strange query', async () => {
    const id = await readyItem(me);
    await itemRepo.update(me, id, { archived: true });
    expect((await reanalyse(id)).status).toBe(409);
    expect((await reanalyse(id, '?force=maybe')).status).toBe(400);
    expect((await stored(id)).status).toBe('archived');
  });

  it('stops after 20 a day', async () => {
    await call('user_quota', 'get', '/me');
    const all = await Promise.all(
      Array.from({ length: 21 }, () => reanalyse(unknownId, '', 'user_quota')),
    );
    expect(all.filter((res) => res.status === 404)).toHaveLength(20);
    expect(all.filter((res) => res.status === 429)).toHaveLength(1);
  });
});

describe('DELETE /items/:id, GET /items/deleted, POST /items/:id/restore', () => {
  const remove = (id: string) => call('user_a', 'delete', `/items/${id}`);
  const restore = (id: string) => call('user_a', 'post', `/items/${id}/restore`);
  const deleted = async (user = 'user_a') =>
    DeletedItemsSchema.parse((await call(user, 'get', '/items/deleted')).body).data;

  it('needs auth for the list of deleted items', async () => {
    expect((await call(null, 'get', '/items/deleted')).status).toBe(401);
  });

  it('hides an item at once, lists it as deleted, and brings it back as it was', async () => {
    const id = await readyItem(me);
    expect((await remove(id)).status).toBe(204);
    expect((await call('user_a', 'get', `/items/${id}`)).status).toBe(404);
    const [item] = await deleted();
    expect(item?.id).toBe(id);
    expect(item?.deletedAt).not.toBeNull();
    expect(await deleted('user_b')).toEqual([]);

    const res = await restore(id);
    expect(res.status).toBe(200);
    expect(ItemSchema.parse(res.body)).toMatchObject({ id, status: 'ready', deletedAt: null });
    expect(await deleted()).toEqual([]);
    expect(add).not.toHaveBeenCalled();
  });

  it('can be repeated, as happens with double taps', async () => {
    const id = await readyItem(me);
    expect([(await remove(id)).status, (await remove(id)).status]).toEqual([204, 204]);
    expect([(await restore(id)).status, (await restore(id)).status]).toEqual([200, 200]);
  });

  it('restores until the 7 days are over', async () => {
    const [inTime, tooLate] = [await readyItem(me), await readyItem(me)];
    const now = Date.now();
    await itemRepo.softDelete(me, inTime, new Date(now - 7 * DAY_MS + 60_000));
    await itemRepo.softDelete(me, tooLate, new Date(now - 7 * DAY_MS));
    expect((await deleted()).map((item) => item.id)).toEqual([inTime]);
    expect((await restore(tooLate)).status).toBe(404);
    expect((await restore(inTime)).status).toBe(200);
  });

  it('starts an analysis that was skipped while the item was deleted', async () => {
    const id = await newItem(me);
    await remove(id);
    expect((await restore(id)).status).toBe(200);
    expect(add).toHaveBeenCalledExactlyOnceWith('item-analysis', { userId: me, itemId: id });
  });

  it('is 409 when the wardrobe has filled up in the meantime', async () => {
    const id = await readyItem(me);
    await remove(id);
    const { image } = await stored(id);
    await ItemModel.insertMany(
      Array.from({ length: 500 }, (_, i) => ({
        userId: me,
        image: { ...image, publicId: `full/${i}` },
      })),
    );
    const res = await restore(id);
    expect(res.status).toBe(409);
    expect(problem(res).type).toBe('urn:wearcircle:problem:wardrobe-full');
    expect(await deleted()).toHaveLength(1);
  });
});

describe('GET /items/summary', () => {
  it('counts what can be worn now, and only your own', async () => {
    const other = MeSchema.parse((await call('user_b', 'get', '/me')).body).id;
    await seedWardrobe(other, [{ slot: 'one_piece' }]);
    await seedWardrobe(me, [
      { slot: 'top' },
      { slot: 'top' },
      { slot: 'footwear' },
      { slot: 'bottom', status: 'archived' },
      { slot: 'bottom', status: 'processing' },
      { slot: 'bottom', deletedAt: new Date() },
    ]);
    const res = await call('user_a', 'get', '/items/summary');
    expect(res.status).toBe(200);
    expect(ItemSummarySchema.parse(res.body)).toEqual({
      total: 3,
      slots: { top: 2, bottom: 0, one_piece: 0, outerwear: 0, footwear: 1, accessory: 0 },
    });
  });

  it('is all zeros for a new user, and 401 without auth', async () => {
    const { total, slots } = ItemSummarySchema.parse(
      (await call('user_a', 'get', '/items/summary')).body,
    );
    expect(total).toBe(0);
    expect(Object.values(slots)).toEqual([0, 0, 0, 0, 0, 0]);
    expect((await call(null, 'get', '/items/summary')).status).toBe(401);
  });
});
