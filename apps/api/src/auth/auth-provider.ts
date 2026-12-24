import type { Request, RequestHandler } from 'express';

export type AuthUser = { id: string; clerkUserId: string };
export type AuthProfile = { email: string; name: string };

/** What the API needs from an auth service. Clerk in production, a header in tests. */
export interface AuthProvider {
  middleware: RequestHandler;
  getClerkUserId(req: Request): string | null;
  fetchProfile(clerkUserId: string): Promise<AuthProfile>;
}
