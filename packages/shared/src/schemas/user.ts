import { z } from 'zod';
import { WARDROBE_SECTIONS } from '../taxonomy.ts';

/**
 * Every version of the privacy policy and the terms that somebody could agree to, oldest first. Add
 * one when the text changes in a way people should know about: everybody is then asked again.
 */
export const POLICY_VERSIONS = ['draft-2026-12', '2026-12-30'] as const;
export const CURRENT_POLICY: (typeof POLICY_VERSIONS)[number] = '2026-12-30';

const NameSchema = z.string().trim().min(1).max(80);
export const CitySchema = z.string().trim().min(1).max(80);
const ShortTagsSchema = z.array(z.string().trim().min(1).max(30)).max(20);

export const UserProfileSchema = z.strictObject({
  wardrobeSection: z.enum(WARDROBE_SECTIONS),
  city: CitySchema.optional(),
  stylePrefs: ShortTagsSchema,
  avoidColors: ShortTagsSchema,
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/** Body of PATCH /me. Only the fields that are sent change. */
export const UpdateMeSchema = z
  .strictObject({
    name: NameSchema.optional(),
    profile: z
      .strictObject({
        wardrobeSection: z.enum(WARDROBE_SECTIONS).optional(),
        // null clears the city; leaving it out keeps the current one
        city: CitySchema.nullable().optional(),
        stylePrefs: ShortTagsSchema.optional(),
        avoidColors: ShortTagsSchema.optional(),
      })
      .optional(),
    // The server picks the timestamp, so the client can only say "done"
    onboardingCompleted: z.literal(true).optional(),
    // Says which text the user has seen: an open tab can still show an older one
    consent: z.strictObject({ policyVersion: z.enum(POLICY_VERSIONS) }).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to update' });
export type UpdateMe = z.infer<typeof UpdateMeSchema>;

/** The user as returned by GET /me and PATCH /me. */
export const MeSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  profile: UserProfileSchema,
  onboardingCompletedAt: z.iso.datetime().nullable(),
  consent: z.object({ acceptedAt: z.iso.datetime(), policyVersion: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});
export type Me = z.infer<typeof MeSchema>;

export const hasAgreed = ({ consent }: Pick<Me, 'consent'>): boolean =>
  consent?.policyVersion === CURRENT_POLICY;
