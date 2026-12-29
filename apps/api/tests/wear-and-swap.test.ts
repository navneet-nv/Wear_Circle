import {
  ItemSchema,
  MeSchema,
  ProblemDetailsSchema,
  RecommendationSchema,
  SwapOptionsSchema,
  WearLogPageSchema,
  WearLogSchema,
  type Recommendation,
} from '@wearwise/shared';
import { Types } from 'mongoose';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { RecommendationModel } from '../src/modules/recommendations/recommendation.model.ts';
import { dateInIndia } from '../src/modules/recommendations/season.ts';
import { WearLogModel } from '../src/modules/wearlogs/wear-log.model.ts';
import { fakeStylist, type RerankQuestion } from './helpers/fake-stylist.ts';
import { occasion } from './helpers/outfits.ts';
import { testApp } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { seedWardrobe, stored, type SeedItem } from './helpers/test-items.ts';

useTestDb();

let understood = occasion();
/** The AI keeps the order of the points here, so the first outfit is the best one. */
const pickFirst = ({ pick, outfits }: RerankQuestion) => ({
  picks: outfits.slice(0, pick).map(({ id }) => ({
    candidateId: id,
    title: `Title ${id}`,
    reason: 'Written by the AI.',
  })),
});
const app = testApp({}, { ai: fakeStylist({ parse: () => understood, choose: pickFirst }) });

type Method = 'get' | 'post' | 'patch' | 'delete';
const call = (user: string | null, method: Method, path: string, body?: object) => {
  const req = request(app)[method](`/api/v1${path}`);
  if (user) req.set('x-test-user', user);
  return body ? req.send(body) : req;
};
const problem = (res: { body: unknown }) => ProblemDetailsSchema.parse(res.body);
const idOf = async (user: string) => MeSchema.parse((await call(user, 'get', '/me')).body).id;
const today = () => dateInIndia(new Date());
const unknownId = new Types.ObjectId().toString();

const clothes: SeedItem[] = [
  { name: 'Shirt', occasions: ['party'] },
  { name: 'Polo', category: 'polo', occasions: ['party'] },
  { name: 'Tee', category: 'tshirt', formality: 2 },
  { slot: 'bottom', name: 'Trousers', occasions: ['party'] },
  { slot: 'bottom', category: 'jeans', name: 'Jeans' },
  { slot: 'footwear', name: 'Loafers', occasions: ['party'] },
  { slot: 'footwear', category: 'sneakers', name: 'Sneakers' },
];

async function ask(body: object = { text: 'party' }, user = 'user_a'): Promise<Recommendation> {
  const res = await call(user, 'post', '/recommendations', body);
  expect(res.status).toBe(201);
  return RecommendationSchema.parse(res.body);
}
const outfitOf = ({ outfits }: Recommendation, index = 0) => {
  const outfit = outfits[index];
  if (!outfit) throw new Error(`there is no outfit ${index}`);
  return outfit;
};
const namesOf = (recommendation: Recommendation, index = 0) =>
  outfitOf(recommendation, index).items.map(({ attributes }) => attributes?.name);
const pieceOf = (recommendation: Recommendation, slot: string) => {
  const piece = outfitOf(recommendation).items.find((item) => item.attributes?.slot === slot);
  if (!piece) throw new Error(`the outfit has no ${slot}`);
  return piece;
};
const wear = (recommendationId: string, outfitIndex = 0, user = 'user_a') =>
  call(user, 'post', '/wearlogs', { recommendationId, outfitIndex });

let me: string;
let mine: string[];
beforeEach(async () => {
  understood = occasion();
  me = await idOf('user_a');
  mine = await seedWardrobe(me, clothes);
});

describe('who may do what', () => {
  const routes: [Method, (id: string) => string, object?][] = [
    ['post', (id) => `/recommendations/${id}/feedback`, { rating: { index: 0, value: 1 } }],
    ['post', (id) => `/recommendations/${id}/outfits/0/swap`, { replace: unknownId }],
    ['patch', (id) => `/recommendations/${id}/outfits/0`, { replace: unknownId, with: unknownId }],
    ['delete', (id) => `/wearlogs/${id}`],
  ];
  it.each(routes)('%s %s: 401, 400 and 404', async (method, path, body) => {
    const { id } = await ask();
    expect((await call(null, method, path(id), body)).status).toBe(401);
    expect((await call('user_a', method, path('abc'), body)).status).toBe(400);
    expect((await call('user_a', method, path(unknownId), body)).status).toBe(404);
    // Somebody else's looks exactly like one that does not exist
    expect((await call('user_b', method, path(id), body)).status).toBe(404);
  });

  it('keeps the wear history private as well', async () => {
    const { id } = await ask();
    expect((await call(null, 'post', '/wearlogs', {})).status).toBe(401);
    expect((await call(null, 'get', '/wearlogs')).status).toBe(401);
    expect((await wear(id, 0, 'user_b')).status).toBe(404);
    const log = WearLogSchema.parse((await wear(id)).body);
    expect((await call('user_b', 'delete', `/wearlogs/${log.id}`)).status).toBe(404);
    expect((await call('user_b', 'get', '/wearlogs')).body).toEqual({ data: [], nextCursor: null });
    expect(await WearLogModel.countDocuments()).toBe(1);
  });

  it.each([
    [{}],
    [{ rating: { index: 3, value: 1 } }],
    [{ rating: { index: 0, value: 5 } }],
    [{ comment: '  ' }],
    [{ comment: 'x'.repeat(501) }],
    [{ rating: { index: 0, value: 1 }, userId: unknownId }],
  ])('refuses the feedback %j', async (body) => {
    const { id } = await ask();
    expect((await call('user_a', 'post', `/recommendations/${id}/feedback`, body)).status).toBe(
      400,
    );
  });
});

describe('ratings', () => {
  const rate = async (id: string, index: number, value: 1 | -1 | null) => {
    const body = { rating: { index, value } };
    const res = await call('user_a', 'post', `/recommendations/${id}/feedback`, body);
    expect(res.status).toBe(200);
    return RecommendationSchema.parse(res.body);
  };

  it('are kept for each outfit, can change and can be taken back', async () => {
    const { id } = await ask();
    await rate(id, 0, 1);
    await rate(id, 1, 1);
    const changed = await rate(id, 1, -1);
    expect(changed.outfits.map(({ rating }) => rating)).toEqual([1, -1, null]);
    const back = await rate(id, 0, null);
    expect(back.outfits.map(({ rating }) => rating)).toEqual([null, -1, null]);
    const read = await call('user_a', 'get', `/recommendations/${id}`);
    expect(RecommendationSchema.parse(read.body)).toEqual(back);
  });

  it('are 404 for an outfit that was never suggested', async () => {
    const { id } = await ask();
    await RecommendationModel.updateOne({ _id: id }, { $set: { outfits: [] } });
    const body = { rating: { index: 0, value: 1 } };
    const res = await call('user_a', 'post', `/recommendations/${id}/feedback`, body);
    expect(res.status).toBe(404);
    expect((await RecommendationModel.findById(id).orFail().lean()).outfits).toEqual([]);
  });

  it('come with a comment, if the user writes one', async () => {
    const { id } = await ask();
    const body = { comment: ' Too formal for us ', rating: { index: 0, value: -1 } };
    expect((await call('user_a', 'post', `/recommendations/${id}/feedback`, body)).status).toBe(
      200,
    );
    const saved = await RecommendationModel.findById(id).orFail().lean();
    expect(saved.comment).toBe('Too formal for us');
    expect(saved.outfits[0]?.rating).toBe(-1);
  });

  it('change what is suggested next', async () => {
    const before = await ask();
    const favourite = namesOf(before);
    await rate(before.id, 0, -1);
    const after = await ask();
    expect(outfitOf(after).score).toBeGreaterThan(0);
    const again = after.outfits.find(
      (_, index) => namesOf(after, index).join() === favourite.join(),
    );
    // It may still be suggested, but with fewer points
    if (again) expect(again.score).toBeLessThan(outfitOf(before).score);
    expect(again?.scoreBreakdown.feedback ?? 0).toBeLessThan(2.5);

    await rate(before.id, 0, 1);
    const liked = await ask();
    expect(namesOf(liked)).toEqual(favourite);
    expect(outfitOf(liked).scoreBreakdown.feedback).toBe(5);
  });
});

describe("I'll wear this", () => {
  it('saves the outfit for today and counts it for every piece', async () => {
    const recommendation = await ask();
    const res = await wear(recommendation.id);
    expect(res.status).toBe(201);
    const log = WearLogSchema.parse(res.body);
    expect(log).toMatchObject({
      wornOn: today(),
      occasionType: 'party',
      isComplete: true,
      recommendationId: recommendation.id,
    });
    expect(log.items.map(({ id }) => id)).toEqual(
      outfitOf(recommendation).items.map(({ id }) => id),
    );
    for (const { id } of log.items) {
      const { stats } = await stored(id);
      expect(stats.wearCount).toBe(1);
      expect(stats.lastWornAt?.toISOString()).toBe(`${today()}T00:00:00.000Z`);
    }
    const read = await call('user_a', 'get', `/recommendations/${recommendation.id}`);
    const { outfits } = RecommendationSchema.parse(read.body);
    expect(outfits.map(({ worn }) => worn)).toEqual([{ id: log.id, wornOn: today() }, null, null]);
  });

  it('counts once, however often and however fast somebody taps', async () => {
    const { id } = await ask();
    const taps = await Promise.all([wear(id), wear(id), wear(id)]);
    expect(taps.map(({ status }) => status)).toEqual([201, 201, 201]);
    await wear(id);
    expect(await WearLogModel.countDocuments()).toBe(1);
    const [first] = WearLogSchema.parse(taps[0]?.body).items;
    expect((await stored(first?.id ?? '')).stats.wearCount).toBe(1);
  });

  it('is saved for the day of the occasion when that is still ahead', async () => {
    const ahead = await ask({ text: 'party', date: '2099-02-14' });
    expect(WearLogSchema.parse((await wear(ahead.id)).body).wornOn).toBe('2099-02-14');
    const past = await ask({ text: 'party', date: '2020-02-14' });
    expect(WearLogSchema.parse((await wear(past.id)).body).wornOn).toBe(today());
  });

  it('can be undone, and the counts go back', async () => {
    const first = await ask();
    const later = await ask({ text: 'party', date: '2099-02-14' });
    const today1 = WearLogSchema.parse((await wear(first.id)).body);
    const shirt = today1.items[0]?.id ?? '';
    await WearLogModel.create({
      userId: me,
      itemIds: [shirt],
      itemsKey: shirt,
      wornOn: new Date('2026-01-05'),
      occasionType: 'office',
      recommendationId: later.id,
      outfitIndex: 2,
    });
    expect((await call('user_a', 'delete', `/wearlogs/${today1.id}`)).status).toBe(204);
    const { stats } = await stored(shirt);
    expect(stats.wearCount).toBe(1);
    expect(stats.lastWornAt?.toISOString()).toBe('2026-01-05T00:00:00.000Z');
    expect((await stored(today1.items[1]?.id ?? '')).stats).toEqual({ wearCount: 0 });
    // Gone is gone
    expect((await call('user_a', 'delete', `/wearlogs/${today1.id}`)).status).toBe(404);
  });

  it('does not touch what an edit or an analysis relies on', async () => {
    const recommendation = await ask();
    const [piece] = outfitOf(recommendation).items;
    const before = await stored(piece?.id ?? '');
    await wear(recommendation.id);
    expect((await stored(piece?.id ?? '')).updatedAt).toEqual(before.updatedAt);
  });

  it('is 409 when a piece is gone, and 404 for an outfit that does not exist', async () => {
    const recommendation = await ask();
    await itemRepo.softDelete(me, pieceOf(recommendation, 'top').id);
    const res = await wear(recommendation.id);
    expect(res.status).toBe(409);
    expect(problem(res).type).toBe('urn:wearwise:problem:outfit-incomplete');
    expect((await wear(unknownId)).status).toBe(404);
    expect((await call('user_a', 'post', '/wearlogs', { recommendationId: 'x' })).status).toBe(400);
    expect(await WearLogModel.countDocuments()).toBe(0);
  });

  it('makes the same clothes less likely around that day, and only then', async () => {
    const before = await ask();
    await wear(before.id);
    const pieces = new Set(outfitOf(before).items.map(({ id }) => id));
    const isSame = ({ items }: { items: { id: string }[] }) =>
      items.every(({ id }) => pieces.has(id));
    const now = await ask();
    // Every outfit loses points for each piece that was worn, on both counts
    const shares = now.outfits.map(
      ({ items }) => items.filter(({ id }) => pieces.has(id)).length / items.length,
    );
    expect(Math.max(...shares)).toBeGreaterThan(0);
    now.outfits.forEach(({ scoreBreakdown }, index) => {
      expect(scoreBreakdown.freshness).toBeCloseTo(5 * (1 - (shares[index] ?? 0)), 1);
    });
    const nextYear = await ask({ text: 'party', date: '2099-01-01' });
    expect(nextYear.outfits.some(isSame)).toBe(true);
    for (const outfit of nextYear.outfits) expect(outfit.scoreBreakdown.freshness).toBe(5);
  });
});

it('takes wearing something as liking it, unless the user said otherwise', async () => {
  const feedbackAfter = async () => {
    const { outfits } = await ask({ text: 'party', date: '2099-01-01' });
    const same = outfits.find(({ items }) => items.map(({ id }) => id).join() === worn);
    return same?.scoreBreakdown.feedback;
  };
  const recommendation = await ask();
  const worn = outfitOf(recommendation)
    .items.map(({ id }) => id)
    .join();
  expect(await feedbackAfter()).toBe(2.5);
  await wear(recommendation.id);
  expect(await feedbackAfter()).toBe(5);
  const body = { rating: { index: 0, value: -1 } };
  await call('user_a', 'post', `/recommendations/${recommendation.id}/feedback`, body);
  // With 0 points it can also drop out of the three
  expect((await feedbackAfter()) ?? 0).toBe(0);
});

describe('GET /wearlogs', () => {
  it('lists the latest day first, page by page, without clothes that are gone', async () => {
    const recommendation = await ask();
    const add = (day: string, index: number) =>
      WearLogModel.create({
        userId: me,
        itemIds: mine.slice(0, 2),
        itemsKey: `${index}`,
        wornOn: new Date(day),
        occasionType: 'party',
        recommendationId: recommendation.id,
        outfitIndex: 0,
      });
    await add('2026-03-01', 1);
    await add('2026-05-01', 2);
    await add('2026-04-01', 3);
    await add('2026-05-01', 4);
    await itemRepo.softDelete(me, mine[0] ?? '');
    const page = async (query: string) =>
      WearLogPageSchema.parse((await call('user_a', 'get', `/wearlogs?${query}`)).body);
    const first = await page('limit=3');
    expect(first.data.map(({ wornOn }) => wornOn)).toEqual([
      '2026-05-01',
      '2026-05-01',
      '2026-04-01',
    ]);
    expect(first.data[0]).toMatchObject({ isComplete: false });
    expect(first.data[0]?.items.map(({ id }) => id)).toEqual([mine[1]]);
    const second = await page(`limit=3&cursor=${first.nextCursor ?? ''}`);
    expect(second.data.map(({ wornOn }) => wornOn)).toEqual(['2026-03-01']);
    expect(second.nextCursor).toBeNull();
    expect((await call('user_a', 'get', '/wearlogs?limit=99')).status).toBe(400);
  });
});

describe('swapping a piece', () => {
  const optionsFor = async (recommendation: Recommendation, replace: string, index = 0) => {
    const path = `/recommendations/${recommendation.id}/outfits/${index}/swap`;
    const res = await call('user_a', 'post', path, { replace });
    return { status: res.status, body: res.body as unknown };
  };
  const swap = (recommendation: Recommendation, replace: string, replacement: string, index = 0) =>
    call('user_a', 'patch', `/recommendations/${recommendation.id}/outfits/${index}`, {
      replace,
      with: replacement,
    });

  it('offers other items of the same kind, best first, and never the same one', async () => {
    const recommendation = await ask();
    const top = pieceOf(recommendation, 'top');
    const { status, body } = await optionsFor(recommendation, top.id);
    expect(status).toBe(200);
    const { data } = SwapOptionsSchema.parse(body);
    expect(data.map(({ attributes }) => attributes?.slot)).toEqual(['top', 'top']);
    expect(data.map(({ id }) => id)).not.toContain(top.id);
    // The T-shirt is too casual and not made for a party
    expect(data.at(-1)?.attributes?.name).toBe('Tee');
  });

  it('shows five at most', async () => {
    await seedWardrobe(
      me,
      Array.from({ length: 9 }, (_, index) => ({ name: `Top ${index}` })),
    );
    const recommendation = await ask();
    const { body } = await optionsFor(recommendation, pieceOf(recommendation, 'top').id);
    expect(SwapOptionsSchema.parse(body).data).toHaveLength(5);
  });

  it('saves the new outfit, with new points and words and without the old rating', async () => {
    const before = await ask();
    const { id } = before;
    const body = { rating: { index: 0, value: 1 } };
    await call('user_a', 'post', `/recommendations/${id}/feedback`, body);
    const top = pieceOf(before, 'top');
    const tee = mine[2] ?? '';
    const res = await swap(before, top.id, tee);
    expect(res.status).toBe(200);
    const after = RecommendationSchema.parse(res.body);
    expect(namesOf(after)).toEqual(['Tee', ...namesOf(before).slice(1)]);
    expect(outfitOf(after)).toMatchObject({ rating: null, isComplete: true });
    expect(outfitOf(after).score).toBeLessThan(outfitOf(before).score);
    expect(outfitOf(after).title).not.toBe(outfitOf(before).title);
    expect(outfitOf(after).reason).not.toContain('Written by the AI');
    expect(after.outfits.slice(1)).toEqual(before.outfits.slice(1));
    const read = await call('user_a', 'get', `/recommendations/${id}`);
    expect(RecommendationSchema.parse(read.body)).toEqual(after);
  });

  it('refuses what does not belong there', async () => {
    const recommendation = await ask();
    const top = pieceOf(recommendation, 'top');
    const [foreign = ''] = await seedWardrobe(await idOf('user_b'), [{ name: 'Not mine' }]);
    const trousers = mine[3] ?? '';
    for (const replacement of [foreign, unknownId, trousers, top.id]) {
      const res = await swap(recommendation, top.id, replacement);
      expect(res.status).toBe(409);
      expect(problem(res).type).toBe('urn:wearwise:problem:swap-not-possible');
    }
    const notInOutfit = mine.find((id) => outfitOf(recommendation).items.every((i) => i.id !== id));
    expect((await optionsFor(recommendation, notInOutfit ?? '')).status).toBe(404);
    expect((await optionsFor(recommendation, top.id, 9)).status).toBe(400);
    const read = await call('user_a', 'get', `/recommendations/${recommendation.id}`);
    expect(RecommendationSchema.parse(read.body)).toEqual(recommendation);
  });

  it('never offers what is not allowed for the occasion', async () => {
    understood = occasion({
      occasionType: 'wedding',
      formalityTarget: { min: 4, max: 5 },
      avoidColors: ['black'],
    });
    const black = [{ name: 'black', hex: '#111111', share: 1 }];
    await seedWardrobe(me, [
      { slot: 'one_piece', category: 'kurta_pajama_set', name: 'Kurta set', formality: 5 },
      { slot: 'footwear', category: 'juttis', name: 'Juttis', formality: 5 },
      { slot: 'footwear', category: 'slippers', name: 'Slippers', formality: 5 },
      { slot: 'footwear', category: 'mojaris', name: 'Black mojaris', formality: 5, colors: black },
    ]);
    const recommendation = await ask({ text: 'shaadi' });
    const { body } = await optionsFor(recommendation, pieceOf(recommendation, 'footwear').id);
    const names = SwapOptionsSchema.parse(body).data.map(({ attributes }) => attributes?.name);
    expect(names).not.toContain('Slippers');
    expect(names).not.toContain('Black mojaris');
    expect(names).toContain('Loafers');
  });

  it('takes a tie away together with the shirt it needs', async () => {
    const [tie = ''] = await seedWardrobe(me, [
      { slot: 'accessory', category: 'tie', name: 'Tie', occasions: ['party'] },
    ]);
    const recommendation = await ask();
    const index = recommendation.outfits.findIndex(({ items }) =>
      items.some(({ id }) => id === tie),
    );
    const shirt = outfitOf(recommendation, index).items[0]?.id ?? '';
    const tee = mine[2] ?? '';
    const after = RecommendationSchema.parse((await swap(recommendation, shirt, tee, index)).body);
    expect(namesOf(after, index)).not.toContain('Tie');
    expect(outfitOf(after, index).items).toHaveLength(3);
  });

  it('is not possible while the outfit is worn, and is again after undoing that', async () => {
    const recommendation = await ask();
    const top = pieceOf(recommendation, 'top');
    const log = WearLogSchema.parse((await wear(recommendation.id)).body);
    const refused = await optionsFor(recommendation, top.id);
    expect(refused.status).toBe(409);
    expect(problem(refused).type).toBe('urn:wearwise:problem:outfit-worn');
    await call('user_a', 'delete', `/wearlogs/${log.id}`);
    expect((await optionsFor(recommendation, top.id)).status).toBe(200);
  });

  it('is 409 when another piece of the outfit is gone', async () => {
    const recommendation = await ask();
    await itemRepo.softDelete(me, pieceOf(recommendation, 'footwear').id);
    const refused = await optionsFor(recommendation, pieceOf(recommendation, 'top').id);
    expect(refused.status).toBe(409);
    expect(problem(refused).type).toBe('urn:wearwise:problem:outfit-incomplete');
  });
});

it('shows on the item how often it was worn', async () => {
  const recommendation = await ask();
  await wear(recommendation.id);
  const { id } = pieceOf(recommendation, 'top');
  const item = ItemSchema.parse((await call('user_a', 'get', `/items/${id}`)).body);
  expect(item.stats).toEqual({ wearCount: 1, lastWornAt: `${today()}T00:00:00.000Z` });
});
