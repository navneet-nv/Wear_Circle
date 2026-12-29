import { z } from 'zod';
import { OCCASION_TYPES } from '../taxonomy.ts';
import { PaginatedSchema } from './api.ts';
import { ItemSchema } from './item.ts';

const IdSchema = z.string().regex(/^[0-9a-f]{24}$/, 'This is not an ID');

/** An entry in the wear history, as an outfit refers to it. */
export const WornSchema = z.object({ id: z.string(), wornOn: z.iso.date() });
export type Worn = z.infer<typeof WornSchema>;

/**
 * Body of POST /wearlogs. The clothes, the day and the occasion are those of the saved answer, so
 * the client cannot send wrong ones.
 */
export const CreateWearLogSchema = z.strictObject({
  recommendationId: IdSchema,
  outfitIndex: z.number().int().min(0).max(2),
});
export type CreateWearLog = z.infer<typeof CreateWearLogSchema>;

/** Path of every route about one entry. */
export const WearLogParamsSchema = z.strictObject({ id: IdSchema });

export const WearLogSchema = WornSchema.extend({
  occasionType: z.enum(OCCASION_TYPES),
  // Clothes first, accessories last. Items that were deleted since then are left out.
  items: z.array(ItemSchema),
  isComplete: z.boolean(),
  recommendationId: z.string(),
});
export type WearLog = z.infer<typeof WearLogSchema>;

/** Query of GET /wearlogs. */
export const ListWearLogsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(200).optional(),
});
export type ListWearLogsQuery = z.infer<typeof ListWearLogsQuerySchema>;

/** Answer of GET /wearlogs, latest day first. */
export const WearLogPageSchema = PaginatedSchema(WearLogSchema);
export type WearLogPage = z.infer<typeof WearLogPageSchema>;
