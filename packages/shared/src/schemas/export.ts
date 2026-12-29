import { z } from 'zod';
import { OCCASION_TYPES } from '../taxonomy.ts';
import { ItemSchema } from './item.ts';
import { ParsedOccasionSchema, RecommendRequestSchema } from './occasion.ts';
import { RatingSchema } from './recommendation.ts';
import { MeSchema } from './user.ts';

const ExportedOutfitSchema = z.object({
  title: z.string(),
  reason: z.string(),
  // These refer to the items below. An item that was deleted for good is no longer there.
  itemIds: z.array(z.string()),
  rating: RatingSchema.nullable(),
});

/** Answer of GET /me/export: everything we store about one user. */
export const DataExportSchema = z.object({
  exportedAt: z.iso.datetime(),
  account: MeSchema,
  /** Archived and recently deleted ones included. `imageUrl` is the photo. */
  items: z.array(ItemSchema),
  recommendations: z.array(
    z.object({
      id: z.string(),
      createdAt: z.iso.datetime(),
      input: RecommendRequestSchema,
      occasion: ParsedOccasionSchema,
      outfits: z.array(ExportedOutfitSchema),
      missingAdvice: z.string().nullable(),
      comment: z.string().nullable(),
    }),
  ),
  wearLogs: z.array(
    z.object({
      id: z.string(),
      wornOn: z.iso.date(),
      occasionType: z.enum(OCCASION_TYPES),
      itemIds: z.array(z.string()),
      recommendationId: z.string(),
    }),
  ),
});
export type DataExport = z.infer<typeof DataExportSchema>;
