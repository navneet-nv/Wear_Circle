import { clerkMiddleware, createClerkClient, getAuth } from '@clerk/express';
import { z } from 'zod';
import type { Env } from '../config/env.ts';
import { unauthorized } from '../lib/errors.ts';
import type { AuthProvider } from './auth-provider.ts';

const NotFoundSchema = z.object({ status: z.literal(404) });
const isNotFound = (error: unknown) => NotFoundSchema.safeParse(error).success;

export function createClerkAuth(
  env: Pick<Env, 'CLERK_PUBLISHABLE_KEY' | 'CLERK_SECRET_KEY'>,
): AuthProvider {
  const keys = { publishableKey: env.CLERK_PUBLISHABLE_KEY, secretKey: env.CLERK_SECRET_KEY };
  const clerk = createClerkClient(keys);

  return {
    middleware: clerkMiddleware({ ...keys, clerkClient: clerk }),
    getClerkUserId: (req) => getAuth(req).userId,
    fetchProfile: async (clerkUserId) => {
      const user = await clerk.users.getUser(clerkUserId).catch((error: unknown) => {
        throw isNotFound(error) ? unauthorized() : error;
      });
      const email = user.primaryEmailAddress?.emailAddress ?? '';
      const name = user.fullName ?? user.username ?? email.split('@')[0];
      return { email, name: name || 'there' };
    },
    deleteUser: async (clerkUserId) => {
      try {
        await clerk.users.deleteUser(clerkUserId);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },
  };
}
