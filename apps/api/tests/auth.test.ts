import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestAuth } from '../src/auth/test-auth.ts';
import { testApp } from './helpers/test-app.ts';

describe('the x-test-user header outside tests', () => {
  it.each(['production', 'development'] as const)(
    'is rejected when NODE_ENV=%s',
    async (NODE_ENV) => {
      // Uses the real Clerk middleware. No database is connected: a 401 must come before any query.
      const app = testApp({ NODE_ENV, LOG_LEVEL: 'silent' });
      const res = await request(app).get('/api/v1/me').set('x-test-user', 'user_attacker');
      expect(res.status).toBe(401);
      expect(res.type).toBe('application/problem+json');
    },
  );

  it('cannot even be constructed', () => {
    expect(() => createTestAuth({ NODE_ENV: 'production' })).toThrow();
  });

  it('a forged bearer token is a 401 too', async () => {
    const res = await request(testApp({ NODE_ENV: 'production' }))
      .get('/api/v1/me')
      .set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
  });
});
