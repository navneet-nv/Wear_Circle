import { z } from 'zod';
import {
  CATEGORIES,
  OCCASION_TYPES,
  PATTERNS,
  SEASONS,
  SLOTS,
  type Category,
  type Slot,
} from '../taxonomy.ts';
import { PaginatedSchema } from './api.ts';

export const ITEM_STATUSES = ['processing', 'ready', 'failed', 'archived'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const ITEM_FAILURE_REASONS = ['not_clothing', 'unreadable_image', 'ai_error'] as const;
export type ItemFailureReason = (typeof ITEM_FAILURE_REASONS)[number];

export const FITS = ['slim', 'regular', 'relaxed', 'oversized'] as const;
export type Fit = (typeof FITS)[number];

/** How long a deleted item stays in "Recently deleted" before it is removed for good. */
export const ITEM_RECOVERY_DAYS = 7;

const ALL_CATEGORIES: Category[] = SLOTS.flatMap((slot): Category[] => [...CATEGORIES[slot]]);

export function isCategoryInSlot(category: Category, slot: Slot): boolean {
  const categories: readonly Category[] = CATEGORIES[slot];
  return categories.includes(category);
}

export const FivePointScaleSchema = z.literal([1, 2, 3, 4, 5]);

export const ColorSchema = z.strictObject({
  name: z.string().trim().min(1).max(30),
  hex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #1a2b3c')
    .toLowerCase(),
  share: z.number().min(0).max(1),
});
export type Color = z.infer<typeof ColorSchema>;

const attributeFields = {
  name: z.string().trim().min(1).max(80),
  slot: z.enum(SLOTS),
  category: z.enum(ALL_CATEGORIES),
  subcategory: z.string().trim().min(1).max(50),
  // The first colour is treated as the dominant one, so the order is enforced here
  colors: z
    .array(ColorSchema)
    .min(1)
    .max(5)
    .overwrite((colors) => colors.toSorted((a, b) => b.share - a.share)),
  pattern: z.enum(PATTERNS),
  material: z.string().trim().min(1).max(50),
  fit: z.enum(FITS),
  formality: FivePointScaleSchema,
  warmth: FivePointScaleSchema,
  seasons: z.array(z.enum(SEASONS)).min(1).max(SEASONS.length),
  occasions: z.array(z.enum(OCCASION_TYPES)).max(OCCASION_TYPES.length),
  styleTags: z.array(z.string().trim().min(1).max(30)).max(10),
  description: z.string().trim().min(1).max(500),
};

const CATEGORY_SLOT_MISMATCH = 'This category does not belong to the chosen slot';

export const ItemAttributesSchema = z
  .strictObject({
    ...attributeFields,
    subcategory: attributeFields.subcategory.optional(),
    material: attributeFields.material.optional(),
    fit: attributeFields.fit.optional(),
  })
  .superRefine(({ category, slot }, ctx) => {
    if (isCategoryInSlot(category, slot)) return;
    ctx.addIssue({ code: 'custom', path: ['category'], message: CATEGORY_SLOT_MISMATCH });
  });
export type ItemAttributes = z.infer<typeof ItemAttributesSchema>;

const PriceInrSchema = z.number().min(0).max(10_000_000);
const StoreSchema = z.string().trim().min(1).max(80);

export const PurchaseSchema = z.strictObject({
  date: z.iso.date().optional(),
  priceInr: PriceInrSchema.optional(),
  store: StoreSchema.optional(),
});
export type Purchase = z.infer<typeof PurchaseSchema>;

/** Body of POST /items, sent after the photo is in Cloudinary. */
export const CreateItemSchema = z.strictObject({ publicId: z.string().min(1).max(255) });
export type CreateItem = z.infer<typeof CreateItemSchema>;

/** Path of every route about one item. */
export const ItemParamsSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/, 'This is not an item ID'),
});

/** Query of POST /items/:id/reanalyse. `force` replaces what the user has edited. */
export const ReanalyseQuerySchema = z.strictObject({ force: z.stringbool().default(false) });

const hasFields = (value: object) => Object.keys(value).length > 0;

const UpdateItemAttributesSchema = z
  .strictObject(attributeFields)
  .partial()
  .extend({
    // null clears an optional attribute; leaving it out keeps the current one
    subcategory: attributeFields.subcategory.nullable().optional(),
    material: attributeFields.material.nullable().optional(),
    fit: attributeFields.fit.nullable().optional(),
  })
  .superRefine(({ category, slot }, ctx) => {
    if (category === undefined && slot === undefined) return;
    if (category === undefined || slot === undefined) {
      // Checking one against the stored other would let two parallel edits produce a mismatch
      const path = category === undefined ? ['category'] : ['slot'];
      ctx.addIssue({ code: 'custom', path, message: 'Change slot and category together' });
      return;
    }
    if (isCategoryInSlot(category, slot)) return;
    ctx.addIssue({ code: 'custom', path: ['category'], message: CATEGORY_SLOT_MISMATCH });
  })
  .refine(hasFields, { message: 'Send at least one attribute to update' });

/** Body of PATCH /items/:id. Only the fields that are sent change. */
export const UpdateItemSchema = z
  .strictObject({
    attributes: UpdateItemAttributesSchema.optional(),
    purchase: z
      .strictObject({
        date: z.iso.date().nullable().optional(),
        priceInr: PriceInrSchema.nullable().optional(),
        store: StoreSchema.nullable().optional(),
      })
      .refine(hasFields, { message: 'Send at least one purchase field to update' })
      .optional(),
    archived: z.boolean().optional(),
  })
  .refine(hasFields, { message: 'Send at least one field to update' });
export type UpdateItem = z.infer<typeof UpdateItemSchema>;

/** Query of GET /items. Without a status filter, archived items are left out. */
export const ListItemsQuerySchema = z.strictObject({
  slot: z.enum(SLOTS).optional(),
  category: z.enum(ALL_CATEGORIES).optional(),
  color: z.string().trim().min(1).max(30).optional(),
  occasion: z.enum(OCCASION_TYPES).optional(),
  status: z.enum(ITEM_STATUSES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  cursor: z.string().min(1).max(200).optional(),
});
export type ListItemsQuery = z.infer<typeof ListItemsQuerySchema>;

/** What the AI must return for a photo. Attributes are null when it is not clothing. */
export const ItemAnalysisSchema = z
  .strictObject({
    isClothing: z.boolean(),
    confidence: z.number().min(0).max(1),
    attributes: ItemAttributesSchema.nullable(),
  })
  .superRefine(({ isClothing, attributes }, ctx) => {
    if (!isClothing || attributes) return;
    ctx.addIssue({
      code: 'custom',
      path: ['attributes'],
      message: 'Attributes are required when isClothing is true',
    });
  });
export type ItemAnalysis = z.infer<typeof ItemAnalysisSchema>;

/** An item as returned by the API. The original upload URL is never part of it. */
export const ItemSchema = z.object({
  id: z.string(),
  status: z.enum(ITEM_STATUSES),
  // On a ready item: why the last re-analysis failed. Its earlier attributes are still there.
  failureReason: z.enum(ITEM_FAILURE_REASONS).nullable(),
  thumbUrl: z.url(),
  // The same crop in several widths, ready for the `srcset` of an image
  thumbSrcSet: z.string(),
  imageUrl: z.url(),
  // Null until the photo has been analysed
  attributes: ItemAttributesSchema.nullable(),
  attributesSource: z.enum(['ai', 'user_edited']),
  purchase: PurchaseSchema.nullable(),
  stats: z.object({
    wearCount: z.number().int().min(0),
    lastWornAt: z.iso.datetime().nullable(),
  }),
  createdAt: z.iso.datetime(),
  // Set only for items in "Recently deleted"
  deletedAt: z.iso.datetime().nullable(),
});
export type Item = z.infer<typeof ItemSchema>;

/** Answer of GET /items. */
export const ItemPageSchema = PaginatedSchema(ItemSchema);
export type ItemPage = z.infer<typeof ItemPageSchema>;

/** Answer of GET /items/deleted: everything that can still be restored, latest first. */
export const DeletedItemsSchema = z.strictObject({ data: z.array(ItemSchema) });
export type DeletedItems = z.infer<typeof DeletedItemsSchema>;

/** Answer of GET /items/summary: how many items can be worn now, in all and of each kind. */
export const ItemSummarySchema = z.strictObject({
  total: z.number().int().min(0),
  slots: z.record(z.enum(SLOTS), z.number().int().min(0)),
});
export type ItemSummary = z.infer<typeof ItemSummarySchema>;
