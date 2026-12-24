import { clerkMiddleware, createClerkClient, getAuth } from '@clerk/express';
import type { Env } from '../config/env.ts';
import type { AuthProvider } from './auth-provider.ts';

export function createClerkAuth(
  env: Pick<Env, 'CLERK_PUBLISHABLE_KEY' | 'CLERK_SECRET_KEY'>,
): AuthProvider {
  const keys = { publishableKey: env.CLERK_PUBLISHABLE_KEY, secretKey: env.CLERK_SECRET_KEY };
  const clerk = createClerkClient(keys);

  return {
    middleware: clerkMiddleware({ ...keys, clerkClient: clerk }),
    getClerkUserId: (req) => getAuth(req).userId,
    fetchProfile: async (clerkUserId) => {
      const user = await clerk.users.getUser(clerkUserId);
      const email = user.primaryEmailAddress?.emailAddress ?? '';
      const name = user.fullName ?? user.username ?? email.split('@')[0];
      return { email, name: name || 'there' };
    },
  };
}
