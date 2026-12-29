import type { Env } from '../config/env.ts';
import type { AuthProvider } from './auth-provider.ts';

/** Trusts the x-test-user header instead of Clerk. Refuses to exist outside NODE_ENV=test. */
export function createTestAuth(env: Pick<Env, 'NODE_ENV'>): AuthProvider {
  if (env.NODE_ENV !== 'test') throw new Error('Test auth is only available when NODE_ENV=test');
  return {
    middleware: (_req, _res, next) => next(),
    getClerkUserId: (req) => req.get('x-test-user') ?? null,
    fetchProfile: (id) => Promise.resolve({ email: `${id}@example.test`, name: `Test ${id}` }),
    deleteUser: () => Promise.resolve(),
  };
}
