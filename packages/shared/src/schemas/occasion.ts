import { z } from 'zod';
import { OCCASION_TYPES, SEASONS } from '../taxonomy.ts';
import { FivePointScaleSchema } from './item.ts';
import { CitySchema } from './user.ts';

export const TIMES_OF_DAY = ['morning', 'afternoon', 'evening', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export const OCCASION_SETTINGS = ['indoor', 'outdoor', 'mixed'] as const;
export type OccasionSetting = (typeof OCCASION_SETTINGS)[number];

export const AUDIENCES = ['family_elders', 'friends', 'colleagues', 'mixed', 'unknown'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const COMFORT_PRIORITIES = ['low', 'medium', 'high'] as const;
export type ComfortPriority = (typeof COMFORT_PRIORITIES)[number];

/** Body of POST /recommendations: where the user is going, in their own words. */
export const RecommendRequestSchema = z.strictObject({
  text: z.string().trim().min(3).max(500),
  date: z.iso.date().optional(),
  timeOfDay: z.enum(TIMES_OF_DAY).optional(),
  city: CitySchema.optional(),
  setting: z.enum(OCCASION_SETTINGS).optional(),
});
export type RecommendRequest = z.infer<typeof RecommendRequestSchema>;

const ColorNamesSchema = z.array(z.string().trim().min(1).max(30)).max(10);

/** What the app understood. Everything after this step works with it instead of the user's text. */
export const ParsedOccasionSchema = z.strictObject({
  occasionType: z.enum(OCCASION_TYPES),
  formalityTarget: z
    .strictObject({ min: FivePointScaleSchema, max: FivePointScaleSchema })
    .refine(({ min, max }) => min <= max, { message: 'min must not be higher than max' }),
  // "unknown" when nobody said it, so that a guess is never shown as a fact
  setting: z.enum([...OCCASION_SETTINGS, 'unknown']),
  timeOfDay: z.enum([...TIMES_OF_DAY, 'unknown']),
  season: z.enum(SEASONS),
  audience: z.enum(AUDIENCES),
  culturalContext: z.string().trim().min(1).max(100).optional(),
  dressCodeNotes: z.string().trim().min(1).max(200).optional(),
  preferColors: ColorNamesSchema,
  avoidColors: ColorNamesSchema,
  comfortPriority: z.enum(COMFORT_PRIORITIES),
  // Compared with the descriptions of the clothes, so it is about what to wear
  summary: z.string().trim().min(1).max(300),
});
export type ParsedOccasion = z.infer<typeof ParsedOccasionSchema>;
