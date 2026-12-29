import { RecommendRequestSchema, type RecommendRequest } from '@wearcircle/shared';
import { z } from 'zod';

/** What the fields hold: always text, and empty when nothing was chosen. */
export type AskFormValues = Record<'text' | 'date' | 'timeOfDay' | 'setting' | 'city', string>;

export function toFormValues(input: RecommendRequest | null): AskFormValues {
  return {
    text: input?.text ?? '',
    date: input?.date ?? '',
    timeOfDay: input?.timeOfDay ?? '',
    setting: input?.setting ?? '',
    city: input?.city ?? '',
  };
}

export const hasDetails = ({ date, timeOfDay, setting, city }: AskFormValues): boolean =>
  [date, timeOfDay, setting, city].some((value) => value !== '');

/** Leaves out what is empty, then checks the rest with the same rules as the API. */
export const AskFormSchema = z
  .custom<AskFormValues>()
  .transform(({ text, ...details }) => ({
    text,
    ...Object.fromEntries(Object.entries(details).filter(([, value]) => value.trim() !== '')),
  }))
  .pipe(RecommendRequestSchema);

export function describeIssue(issue: z.core.$ZodRawIssue): string {
  if (issue.path?.[0] !== 'text') return 'Please check this.';
  return issue.code === 'too_big'
    ? 'Please use fewer words. 500 characters is the limit.'
    : 'Write a few words about where you are going.';
}
