import type { UpdateMe } from '@wearcircle/shared';
import mongoose from 'mongoose';
import type { AuthProfile } from '../../auth/auth-provider.ts';
import { UserModel, type UserDoc } from './user.model.ts';

export type UserRef = { id: string; isDeleted: boolean };

const toRef = (user: Pick<UserDoc, '_id' | 'deletionRequestedAt'>): UserRef => ({
  id: user._id.toString(),
  isDeleted: user.deletionRequestedAt !== undefined,
});

export async function findByClerkUserId(clerkUserId: string): Promise<UserRef | null> {
  const user = await UserModel.findOne({ clerkUserId }, { deletionRequestedAt: 1 }).lean<UserDoc>();
  return user ? toRef(user) : null;
}

/** Atomic insert-if-missing, so two first requests at the same time still make one user. */
export async function upsertByClerkUserId(
  clerkUserId: string,
  profile: AuthProfile,
): Promise<UserRef> {
  const user = await UserModel.findOneAndUpdate(
    { clerkUserId },
    { $setOnInsert: { email: profile.email, name: profile.name } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean<UserDoc>();
  return toRef(user);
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

/** Always the text the user has just seen, so it replaces an earlier consent. */
export async function setConsent(
  userId: string,
  consent: NonNullable<UserDoc['consent']>,
): Promise<void> {
  await UserModel.updateOne({ _id: userId }, { $set: { consent } });
}

/** Closes the account. Keeps the first time if it was closed already. */
export async function requestDeletion(userId: string, at: Date): Promise<void> {
  await UserModel.updateOne(
    { _id: userId, deletionRequestedAt: null },
    { $set: { deletionRequestedAt: at } },
  );
}

/** Worker only, for all users: accounts that were closed before this time and are still here. */
export async function findDeleted(before: Date, limit: number): Promise<string[]> {
  const users = await UserModel.find({ deletionRequestedAt: mongoose.trusted({ $lt: before }) })
    .sort({ deletionRequestedAt: 1 })
    .limit(limit)
    .select({ _id: 1 })
    .lean();
  return users.map(({ _id }) => _id.toString());
}

/** Worker only: removes the record for good. Checks once more that the user asked for it. */
export async function remove(userId: string): Promise<void> {
  await UserModel.deleteOne({
    _id: userId,
    deletionRequestedAt: mongoose.trusted({ $exists: true }),
  });
}
