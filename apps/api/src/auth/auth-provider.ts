import type { Request, RequestHandler } from 'express';

export type AuthUser = { id: string; clerkUserId: string };
export type AuthProfile = { email: string; name: string };

/** What the API needs from an auth service. Clerk in production, a header in tests. */
export interface AuthProvider {
  middleware: RequestHandler;
  getClerkUserId(req: Request): string | null;
  /** Throws a 401 when the account was deleted: a session outlives it by up to a minute. */
  fetchProfile(clerkUserId: string): Promise<AuthProfile>;
  /** Removes the sign-in for good. Fine to repeat. */
  deleteUser(clerkUserId: string): Promise<void>;
}
