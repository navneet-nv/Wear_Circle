import type { Me, UpdateMe } from '@wearwise/shared';
import { mongo } from 'mongoose';
import type { AuthProfile } from '../../auth/auth-provider.ts';
import { notFound } from '../../lib/errors.ts';
import type { UserDoc } from './user.model.ts';
import * as userRepo from './user.repo.ts';

const DUPLICATE_KEY = 11_000;

/** Returns our user ID for a Clerk user, creating the user on their first request. */
export async function ensureUser(
  clerkUserId: string,
  fetchProfile: () => Promise<AuthProfile>,
): Promise<string> {
  const existing = await userRepo.findIdByClerkUserId(clerkUserId);
  if (existing) return existing;

  const profile = await fetchProfile();
  try {
    return await userRepo.upsertByClerkUserId(clerkUserId, profile);
  } catch (error) {
    // A parallel first request inserted the same user a moment earlier
    if (!(error instanceof mongo.MongoServerError) || error.code !== DUPLICATE_KEY) throw error;
    const winner = await userRepo.findIdByClerkUserId(clerkUserId);
    if (!winner) throw error;
    return winner;
  }
}

function toMe(user: UserDoc): Me {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    profile: {
      wardrobeSection: user.profile.wardrobeSection,
      ...(user.profile.city && { city: user.profile.city }),
      stylePrefs: user.profile.stylePrefs,
      avoidColors: user.profile.avoidColors,
    },
    onboardingCompletedAt: user.onboardingCompletedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getMe(userId: string): Promise<Me> {
  const user = await userRepo.findById(userId);
  if (!user) throw notFound('Your account was not found.');
  return toMe(user);
}

export async function updateMe(userId: string, patch: UpdateMe): Promise<Me> {
  if (patch.onboardingCompleted) await userRepo.markOnboardingCompleted(userId, new Date());
  const user = await userRepo.update(userId, patch);
  if (!user) throw notFound('Your account was not found.');
  return toMe(user);
}
