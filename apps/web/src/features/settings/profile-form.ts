import { UpdateMeSchema, type Me, type UpdateMe, type WardrobeSection } from '@wearcircle/shared';
import { z } from 'zod';

export type ProfileFormValues = {
  name: string;
  wardrobeSection: WardrobeSection;
  city: string;
  stylePrefs: string[];
  avoidColors: string[];
};

export const toProfileValues = ({ name, profile }: Me): ProfileFormValues => ({
  name,
  wardrobeSection: profile.wardrobeSection,
  city: profile.city ?? '',
  stylePrefs: profile.stylePrefs,
  avoidColors: profile.avoidColors,
});

/** An empty city takes the stored one away. The rest has the same rules as the API. */
export const ProfileFormSchema = z
  .custom<ProfileFormValues>()
  .transform(({ name, city, ...profile }): UpdateMe => ({
    name,
    profile: { ...profile, city: city.trim() === '' ? null : city },
  }))
  .pipe(UpdateMeSchema);

export function describeProfileIssue(issue: z.core.$ZodRawIssue): string {
  if (issue.code === 'too_big') return 'Please use fewer characters.';
  return issue.path?.[0] === 'name' ? 'Please tell us what to call you.' : 'Please check this.';
}
