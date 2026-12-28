import { z } from 'zod';
import { WARDROBE_SECTIONS } from '../taxonomy.ts';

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
  createdAt: z.iso.datetime(),
});
export type Me = z.infer<typeof MeSchema>;
