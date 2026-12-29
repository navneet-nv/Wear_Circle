import { WARDROBE_SECTIONS, type UserProfile } from '@wearcircle/shared';
import { model, Schema, type Types } from 'mongoose';

export type UserDoc = {
  _id: Types.ObjectId;
  clerkUserId: string;
  email: string;
  name: string;
  profile: UserProfile;
  onboardingCompletedAt?: Date;
  consent?: { acceptedAt: Date; policyVersion: string };
  limits: { plan: 'free' };
  deletionRequestedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const userSchema = new Schema<UserDoc>(
  {
    clerkUserId: { type: String, required: true, unique: true },
    email: { type: String, default: '' },
    name: { type: String, required: true },
    profile: {
      wardrobeSection: { type: String, enum: WARDROBE_SECTIONS, default: 'both' },
      city: String,
      stylePrefs: { type: [String], default: [] },
      avoidColors: { type: [String], default: [] },
    },
    onboardingCompletedAt: Date,
    consent: { type: new Schema({ acceptedAt: Date, policyVersion: String }, { _id: false }) },
    limits: { plan: { type: String, enum: ['free'], default: 'free' } },
    deletionRequestedAt: Date,
  },
  { timestamps: true, strict: 'throw' },
);

// Only for the sweep. Hardly any user has it.
userSchema.index({ deletionRequestedAt: 1 }, { sparse: true });

export const UserModel = model<UserDoc>('User', userSchema, 'users');
