import {
  MeSchema,
  ProblemDetailsSchema,
  RecommendationPageSchema,
  RecommendationSchema,
} from '@wearcircle/shared';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../src/lib/logger.ts';
import { createIdempotency } from '../src/middleware/idempotency.ts';
import { createRateLimiter } from '../src/middleware/rate-limit.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { RecommendationModel } from '../src/modules/recommendations/recommendation.model.ts';
import { fakeStylist } from './helpers/fake-stylist.ts';
import { testApp } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { seedWardrobe, type SeedItem } from './helpers/test-items.ts';
import { useTestRedis } from './helpers/test-redis.ts';

useTestDb();
const { redis, prefix } = useTestRedis();
const logger = createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
const ai = fakeStylist();
const generateJson = vi.spyOn(ai, 'generateJson');
const app = testApp(
  {},
  {
    ai,
    rateLimiter: createRateLimiter({ redis, logger, prefix }),
    idempotency: createIdempotency({ redis, logger, prefix }),
  },
);

const PATH = '/api/v1/recommendations';
const as = (user: string, method: 'get' | 'post', path = PATH) =>
  request(app)[method](path).set('x-test-user', user);
const ask = (user = 'user_a', body: object = { text: 'dost ki party' }) =>
  as(user, 'post').send(body);
const problem = (res: { body: unknown }) => ProblemDetailsSchema.parse(res.body);
const idOf = async (user: string) => MeSchema.parse((await as(user, 'get', '/api/v1/me')).body).id;

const clothes: SeedItem[] = [
  { name: 'Shirt', occasions: ['party'] },
  { name: 'Polo', category: 'polo', occasions: ['party'] },
  { slot: 'bottom', name: 'Trousers' },
  { slot: 'bottom', category: 'jeans', name: 'Jeans' },
  { slot: 'footwear', name: 'Loafers' },
  { slot: 'footwear', category: 'sneakers', name: 'Sneakers' },
];
let me: string;
beforeEach(async () => {
  generateJson.mockClear();
  me = await idOf('user_a');
});

describe('POST /recommendations', () => {
  it('returns three outfits made of whole items, and saves them', async () => {
    const mine = await seedWardrobe(me, clothes);
    const body = {
      text: '  Birthday party of Asha ',
      date: '2026-12-31',
      timeOfDay: 'night',
      city: 'Silchar',
      setting: 'indoor',
    };
    const res = await ask('user_a', body);
    expect(res.status).toBe(201);
    const recommendation = RecommendationSchema.parse(res.body);
    expect(recommendation.input).toEqual({ ...body, text: 'Birthday party of Asha' });
    expect(recommendation.occasion).toMatchObject({ timeOfDay: 'night', setting: 'indoor' });
    expect(recommendation.engine).toEqual({ mode: 'llm' });
    expect(recommendation.outfits).toHaveLength(3);
    for (const outfit of recommendation.outfits) {
      expect(outfit.isComplete).toBe(true);
      expect(outfit.items).toHaveLength(3);
      expect(outfit.items.every(({ id }) => mine.includes(id))).toBe(true);
      expect(outfit.items[0]?.thumbUrl).toContain('test-cloud');
    }

    const saved = await RecommendationModel.findById(recommendation.id).orFail().lean();
    expect(saved.userId.toString()).toBe(me);
    expect(saved.engine).toMatchObject({ mode: 'llm', occasionSource: 'llm', model: 'fake' });
    expect(saved.engine.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('never tells the client how the engine works inside', async () => {
    await seedWardrobe(me, clothes);
    const { text } = await ask();
    expect(text).not.toMatch(/promptVersion|tokensIn|occasionSource|embedding|similarity":null/);
  });

  it('is 401 without auth and 400 for a request that makes no sense', async () => {
    expect((await request(app).post(PATH).send({ text: 'party' })).status).toBe(401);
    for (const body of [
      {},
      { text: 'hi' },
      { text: 'party', userId: me },
      { text: 'party', date: 'soon' },
    ]) {
      expect((await ask('user_a', body)).status).toBe(400);
    }
    expect(generateJson).not.toHaveBeenCalled();
  });

  it.each<[string, SeedItem[], string]>([
    ['an empty wardrobe', [], 'Add a top, a bottom and a pair of shoes first'],
    ['no shoes', clothes.slice(0, 4), 'Add a pair of shoes first'],
    ['no bottom', [...clothes.slice(0, 2), ...clothes.slice(4)], 'Add a bottom first'],
    ['only a dress', [{ slot: 'one_piece' }], 'Add a pair of shoes first'],
    [
      'shoes that were deleted',
      [...clothes.slice(0, 4), { slot: 'footwear', deletedAt: new Date() }],
      'Add a pair of shoes first',
    ],
  ])('is 422 for %s and says what to add', async (_label, items, detail) => {
    await seedWardrobe(me, items);
    const res = await ask();
    expect(res.status).toBe(422);
    expect(problem(res)).toMatchObject({ type: 'urn:wearcircle:problem:wardrobe-incomplete' });
    expect(problem(res).detail).toContain(detail);
    expect(generateJson).not.toHaveBeenCalled();
  });

  it('needs no top and bottom when there is a one-piece', async () => {
    await seedWardrobe(me, [{ slot: 'one_piece' }, { slot: 'footwear' }]);
    const { outfits, missingAdvice } = RecommendationSchema.parse((await ask()).body);
    expect(outfits).toHaveLength(1);
    expect(missingAdvice).toContain('Only one outfit');
  });

  it('allows 20 a day for each user, and an incomplete wardrobe does not count', async () => {
    expect((await ask()).status).toBe(422);
    await seedWardrobe(me, clothes);
    for (let count = 0; count < 20; count++) expect((await ask()).status).toBe(201);
    const refused = await ask();
    expect(refused.status).toBe(429);
    expect(problem(refused).detail).toContain('all 20 outfit ideas for today');
    await seedWardrobe(await idOf('user_b'), clothes);
    expect((await ask('user_b')).status).toBe(201);
  });

  it('runs once for a double tap, and gives the first answer again', async () => {
    await seedWardrobe(me, clothes);
    const tap = () => ask().set('Idempotency-Key', 'double-tap-1');
    const first = await tap();
    const second = await tap();
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body).toEqual(first.body);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(await RecommendationModel.countDocuments({ userId: me })).toBe(1);
  });
});

describe('GET /recommendations/:id', () => {
  const create = async (user = 'user_a') => RecommendationSchema.parse((await ask(user)).body);
  const read = (id: string, user = 'user_a') => as(user, 'get', `${PATH}/${id}`);

  it('returns what was answered', async () => {
    await seedWardrobe(me, clothes);
    const created = await create();
    const res = await read(created.id);
    expect(res.status).toBe(200);
    expect(RecommendationSchema.parse(res.body)).toEqual(created);
  });

  it('leaves out clothes that were deleted since, and says that the outfit is incomplete', async () => {
    await seedWardrobe(me, clothes);
    const created = await create();
    const [gone] = created.outfits[0]?.items ?? [];
    if (!gone) throw new Error('the outfit has items');
    await itemRepo.softDelete(me, gone.id);
    const { outfits } = RecommendationSchema.parse((await read(created.id)).body);
    expect(outfits[0]).toMatchObject({ isComplete: false });
    expect(outfits[0]?.items).toHaveLength(2);
    for (const outfit of outfits) {
      expect(outfit.items.map(({ id }) => id)).not.toContain(gone.id);
      expect(outfit.isComplete).toBe(outfit.items.length === 3);
    }
  });

  it('is 401 without auth, 400 for a wrong ID and 404 for what is not yours', async () => {
    await seedWardrobe(me, clothes);
    const { id } = await create();
    expect((await request(app).get(`${PATH}/${id}`)).status).toBe(401);
    expect((await read('abc')).status).toBe(400);
    expect((await read(new Types.ObjectId().toString())).status).toBe(404);
    expect((await read(id, 'user_b')).status).toBe(404);
  });
});

describe('GET /recommendations', () => {
  it('lists your own, latest first, page by page', async () => {
    await seedWardrobe(me, clothes);
    await seedWardrobe(await idOf('user_b'), clothes);
    for (const text of ['party one', 'party two', 'party three']) await ask('user_a', { text });
    await ask('user_b', { text: 'someone else' });

    const page = async (query: string) =>
      RecommendationPageSchema.parse((await as('user_a', 'get', `${PATH}?${query}`)).body);
    const first = await page('limit=2');
    expect(first.data.map(({ input }) => input.text)).toEqual(['party three', 'party two']);
    expect(first.data[0]?.outfits[0]?.items).toHaveLength(3);
    const second = await page(`limit=2&cursor=${first.nextCursor ?? ''}`);
    expect(second.data.map(({ input }) => input.text)).toEqual(['party one']);
    expect(second.nextCursor).toBeNull();
  });

  it('is empty at first, 401 without auth and 400 for a broken query', async () => {
    expect((await as('user_a', 'get')).body).toEqual({ data: [], nextCursor: null });
    expect((await request(app).get(PATH)).status).toBe(401);
    expect((await as('user_a', 'get', `${PATH}?limit=99`)).status).toBe(400);
    expect((await as('user_a', 'get', `${PATH}?cursor=nonsense`)).status).toBe(400);
  });
});
