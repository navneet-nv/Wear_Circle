import { MeSchema, RecommendationSchema } from '@wearcircle/shared';
import request from 'supertest';
import { expect, it } from 'vitest';
import { RecommendationModel } from '../src/modules/recommendations/recommendation.model.ts';
import { collectStats } from '../src/modules/stats/stats.ts';
import { UserModel } from '../src/modules/users/user.model.ts';
import { testApp } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { seedWardrobe } from './helpers/test-items.ts';

useTestDb();
const app = testApp();
const DAY_MS = 24 * 60 * 60 * 1000;
const lastWeek = () => new Date(Date.now() - 7 * DAY_MS);

const post = (user: string, path: string, body: object) =>
  request(app).post(`/api/v1${path}`).set('x-test-user', user).send(body);

async function newUser(name: string) {
  const res = await request(app).get('/api/v1/me').set('x-test-user', name);
  const { id } = MeSchema.parse(res.body);
  await seedWardrobe(id, [
    { slot: 'top' },
    { slot: 'bottom' },
    { slot: 'footwear' },
    { slot: 'top', status: 'failed' },
    { slot: 'top', deletedAt: new Date() },
  ]);
  return id;
}
const ask = async (user: string) =>
  RecommendationSchema.parse(
    (await post(user, '/recommendations', { text: 'My secret party' })).body,
  );

it('is all zeros, not an error, before anybody has come', async () => {
  const stats = await collectStats(lastWeek());
  expect(stats.users).toEqual({ all: 0, new: 0, active: 0, closing: 0 });
  expect(stats.recommendations).toMatchObject({ all: 0, perDay: [], fallbackShare: null });
  expect(stats.ratings).toEqual({ up: 0, down: 0, upShare: null });
});

it('counts people, clothes, answers and ratings in the period', async () => {
  await newUser('user_a');
  const quiet = await newUser('user_b');
  await UserModel.collection.updateOne(
    { _id: (await UserModel.findById(quiet).orFail())._id },
    { $set: { createdAt: new Date(Date.now() - 30 * DAY_MS), deletionRequestedAt: new Date() } },
  );
  const [first, second, old] = [await ask('user_a'), await ask('user_a'), await ask('user_a')];
  await post('user_a', `/recommendations/${first.id}/feedback`, { rating: { index: 0, value: 1 } });
  await post('user_a', `/recommendations/${second.id}/feedback`, {
    rating: { index: 0, value: -1 },
  });
  await post('user_a', '/wearlogs', { recommendationId: first.id, outfitIndex: 0 });
  // One answer that took 3 s and had no AI, one with 1 s, and one from before the period
  const change = (id: string, set: object) =>
    RecommendationModel.updateOne({ _id: id }, { $set: set }, { timestamps: false });
  await change(first.id, { 'engine.mode': 'fallback', 'engine.latencyMs': 3000 });
  await change(second.id, {
    'engine.mode': 'llm',
    'engine.latencyMs': 1000,
    'engine.tokensIn': 700,
    'engine.tokensOut': 90,
  });
  await RecommendationModel.collection.updateOne(
    { _id: (await RecommendationModel.findById(old.id).orFail())._id },
    { $set: { createdAt: new Date(Date.now() - 30 * DAY_MS) } },
  );

  const stats = await collectStats(lastWeek());
  expect(stats.users).toEqual({ all: 2, new: 1, active: 1, closing: 1 });
  expect(stats.items).toEqual({ all: 8, new: 8, failed: 2 });
  expect(stats.recommendations).toMatchObject({
    all: 3,
    fallbackShare: 0.5,
    emptyShare: 0,
    averageLatencyMs: 2000,
  });
  expect(stats.recommendations.tokensIn).toBeGreaterThanOrEqual(700);
  expect(stats.recommendations.perDay.reduce((sum, { count }) => sum + count, 0)).toBe(2);
  expect(stats.ratings).toEqual({ up: 1, down: 1, upShare: 0.5 });
  expect(stats.worn).toBe(1);
  // Numbers only: nothing that says who it was or what they wrote
  expect(JSON.stringify(stats)).not.toMatch(/secret|user_|[0-9a-f]{24}/);
});
