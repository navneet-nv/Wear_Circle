import type { UpdateMe } from '@wearwise/shared';
import type { AuthProfile } from '../../auth/auth-provider.ts';
import { UserModel, type UserDoc } from './user.model.ts';

export async function findIdByClerkUserId(clerkUserId: string): Promise<string | null> {
  const user = await UserModel.findOne({ clerkUserId }, { _id: 1 }).lean();
  return user ? user._id.toString() : null;
}

/** Atomic insert-if-missing, so two first requests at the same time still make one user. */
export async function upsertByClerkUserId(
  clerkUserId: string,
  profile: AuthProfile,
): Promise<string> {
  const user = await UserModel.findOneAndUpdate(
    { clerkUserId },
    { $setOnInsert: { email: profile.email, name: profile.name } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return user._id.toString();
}

export async function findById(userId: string): Promise<UserDoc | null> {
  return UserModel.findOne({ _id: userId }).lean<UserDoc>();
}

export async function update(userId: string, patch: UpdateMe): Promise<UserDoc | null> {
  const { city, ...profile } = patch.profile ?? {};
  const set: Record<string, unknown> = {};
  if (patch.name !== undefined) set['name'] = patch.name;
  if (city) set['profile.city'] = city;
  for (const [key, value] of Object.entries(profile)) {
    if (value !== undefined) set[`profile.${key}`] = value;
  }

  return UserModel.findOneAndUpdate(
    { _id: userId },
    { $set: set, ...(city === null && { $unset: { 'profile.city': 1 } }) },
    { returnDocument: 'after', runValidators: true },
  ).lean<UserDoc>();
}

/** Keeps the first completion time if onboarding was already finished. */
export async function markOnboardingCompleted(userId: string, at: Date): Promise<void> {
  await UserModel.updateOne(
    { _id: userId, onboardingCompletedAt: null },
    { $set: { onboardingCompletedAt: at } },
  );
}
