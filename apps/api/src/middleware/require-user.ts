import type { Request, RequestHandler } from 'express';
import type { AuthProvider, AuthUser } from '../auth/auth-provider.ts';
import { accountDeleted, unauthorized } from '../lib/errors.ts';
import { ensureUser } from '../modules/users/user.service.ts';

/** Answers 401 without a session; otherwise finds or creates the user and sets req.user. */
export function createRequireUser(auth: AuthProvider): RequestHandler {
  return async (req, _res, next) => {
    const clerkUserId = auth.getClerkUserId(req);
    if (!clerkUserId) throw unauthorized();

    const { id, isDeleted } = await ensureUser(clerkUserId, () => auth.fetchProfile(clerkUserId));
    // Closed for every route at once, so nothing new appears while everything is being removed
    if (isDeleted) throw accountDeleted();
    req.user = { id, clerkUserId };
    next();
  };
}

/** The signed-in user. Throws 401 if a route forgot requireUser, so it can never be skipped. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
