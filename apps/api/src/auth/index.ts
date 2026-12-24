import type { Env } from '../config/env.ts';
import type { AuthProvider } from './auth-provider.ts';
import { createClerkAuth } from './clerk-auth.ts';
import { createTestAuth } from './test-auth.ts';

export function createAuth(env: Env): AuthProvider {
  return env.NODE_ENV === 'test' ? createTestAuth(env) : createClerkAuth(env);
}
