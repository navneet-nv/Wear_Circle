import { MeSchema } from '@wearcircle/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { UserModel } from '../src/modules/users/user.model.ts';
import { testApp } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';

useTestDb();
const app = testApp();
const me = (user: string) => request(app).get('/api/v1/me').set('x-test-user', user);
const patchMe = (user: string, body: object) =>
  request(app).patch('/api/v1/me').set('x-test-user', user).send(body);

describe('GET /me', () => {
  it('is 401 without auth and creates nobody', async () => {
    const res = await request(app).get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(await UserModel.countDocuments()).toBe(0);
  });

  it('creates the user on the first call and reuses it on the second', async () => {
    const first = MeSchema.parse((await me('user_a')).body);
    const second = MeSchema.parse((await me('user_a')).body);
    expect(first).toMatchObject({
      name: 'Test user_a',
      email: 'user_a@example.test',
      profile: { wardrobeSection: 'both', stylePrefs: [], avoidColors: [] },
      onboardingCompletedAt: null,
    });
    expect(second.id).toBe(first.id);
    expect(await UserModel.countDocuments()).toBe(1);
  });

  it('creates one user when first calls arrive together', async () => {
    const all = await Promise.all(Array.from({ length: 10 }, () => me('user_a')));
    expect(all.map((res) => res.status)).toEqual(Array(10).fill(200));
    expect(await UserModel.countDocuments()).toBe(1);
  });
});

describe('PATCH /me', () => {
  it('is 401 without auth, even with a broken body', async () => {
    const res = await request(app)
      .patch('/api/v1/me')
      .set('Content-Type', 'application/json')
      .send('{oops');
    expect(res.status).toBe(401);
  });

  it('changes only the fields that were sent', async () => {
    await patchMe('user_a', { profile: { city: 'Silchar', stylePrefs: ['minimal'] } });
    const res = await patchMe('user_a', { name: 'Asha', profile: { wardrobeSection: 'menswear' } });
    expect(res.status).toBe(200);
    expect(MeSchema.parse(res.body)).toMatchObject({
      name: 'Asha',
      profile: { wardrobeSection: 'menswear', city: 'Silchar', stylePrefs: ['minimal'] },
    });
  });

  it('clears the city with null', async () => {
    await patchMe('user_a', { profile: { city: 'Silchar' } });
    const res = await patchMe('user_a', { profile: { city: null } });
    expect(MeSchema.parse(res.body).profile.city).toBeUndefined();
  });

  it('keeps the first onboarding time', async () => {
    const first = MeSchema.parse((await patchMe('user_a', { onboardingCompleted: true })).body);
    const again = MeSchema.parse((await patchMe('user_a', { onboardingCompleted: true })).body);
    expect(first.onboardingCompletedAt).not.toBeNull();
    expect(again.onboardingCompletedAt).toBe(first.onboardingCompletedAt);
  });

  it('never touches another user, even when the body names one', async () => {
    const victim = MeSchema.parse((await me('user_b')).body);
    const res = await patchMe('user_a', { id: victim.id, userId: victim.id, name: 'Hacked' });
    expect(res.status).toBe(400);
    await patchMe('user_a', { name: 'Only A' });
    expect(MeSchema.parse((await me('user_b')).body).name).toBe('Test user_b');
  });

  it.each([
    ['an empty body', {}],
    ['an unknown field', { role: 'admin' }],
    ['a mongo operator', { profile: { $gt: '' } }],
    ['a wrong type', { name: 42 }],
  ])('is 400 for %s', async (_label, body) => {
    const res = await patchMe('user_a', body);
    expect(res.status).toBe(400);
    expect(res.type).toBe('application/problem+json');
  });

  it('is 400 for malformed JSON and 413 for a huge body', async () => {
    const bad = await request(app)
      .patch('/api/v1/me')
      .set('x-test-user', 'user_a')
      .set('Content-Type', 'application/json')
      .send('{oops');
    expect(bad.status).toBe(400);
    expect((await patchMe('user_a', { name: 'x'.repeat(200_000) })).status).toBe(413);
  });
});
