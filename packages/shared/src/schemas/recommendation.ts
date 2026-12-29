import { z } from 'zod';
import { PaginatedSchema } from './api.ts';
import { ItemSchema } from './item.ts';
import { ParsedOccasionSchema, RecommendRequestSchema } from './occasion.ts';
import { WornSchema } from './wear-log.ts';

/** How many outfits an answer has, if the wardrobe allows it. */
export const OUTFITS_PER_ANSWER = 3;

export const OUTFIT_TEMPLATES = ['separates', 'one_piece'] as const;
export type OutfitTemplate = (typeof OUTFIT_TEMPLATES)[number];

/** What an outfit gets points for, and the most each part can give. Together 100. */
export const SCORE_POINTS = {
  formality: 30,
  color: 20,
  occasion: 15,
  similarity: 15,
  season: 10,
  freshness: 5,
  feedback: 5,
} as const;
export type ScorePart = keyof typeof SCORE_POINTS;

/**
 * Who chose the outfits and wrote the reasons: the AI, or our own code when the AI did not answer.
 */
export const ENGINE_MODES = ['llm', 'fallback'] as const;
export type EngineMode = (typeof ENGINE_MODES)[number];

export const OUTFIT_TITLE_MAX = 40;
export const OUTFIT_REASON_MAX = 280;

/** Thumbs up or down. */
export const RatingSchema = z.literal([1, -1]);
export type Rating = z.infer<typeof RatingSchema>;

export const OutfitSchema = z.object({
  template: z.enum(OUTFIT_TEMPLATES),
  // Clothes first, accessories last. Items that were deleted since then are left out.
  items: z.array(ItemSchema),
  isComplete: z.boolean(),
  title: z.string(),
  reason: z.string(),
  score: z.number().min(0).max(100),
  scoreBreakdown: z.record(z.enum(Object.keys(SCORE_POINTS) as ScorePart[]), z.number().min(0)),
  rating: RatingSchema.nullable(),
  // The latest day this outfit was or will be worn
  worn: WornSchema.nullable(),
});
export type Outfit = z.infer<typeof OutfitSchema>;

/** Answer of POST /recommendations and GET /recommendations/:id. */
export const RecommendationSchema = z.object({
  id: z.string(),
  input: RecommendRequestSchema,
  occasion: ParsedOccasionSchema,
  // Fewer than three when the wardrobe has no more, and none when nothing in it is right
  outfits: z.array(OutfitSchema).max(OUTFITS_PER_ANSWER),
  /** What to add to the wardrobe for a better answer. */
  missingAdvice: z.string().nullable(),
  engine: z.object({ mode: z.enum(ENGINE_MODES) }),
  createdAt: z.iso.datetime(),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

const OutfitIndexSchema = z
  .number()
  .int()
  .min(0)
  .max(OUTFITS_PER_ANSWER - 1);

/** Path of every route about one recommendation. */
export const RecommendationParamsSchema = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{24}$/, 'This is not a recommendation ID'),
});

/** Body of POST /recommendations/:id/feedback. A rating of null takes an earlier one back. */
export const SendFeedbackSchema = z
  .strictObject({
    rating: z.strictObject({ index: OutfitIndexSchema, value: RatingSchema.nullable() }).optional(),
    comment: z.string().trim().min(1).max(500).optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Send a rating or a comment' });
export type SendFeedback = z.infer<typeof SendFeedbackSchema>;

/** Path of every route about one outfit of a recommendation. */
export const OutfitParamsSchema = RecommendationParamsSchema.extend({
  index: z.coerce.number().pipe(OutfitIndexSchema),
});

const ItemIdSchema = z.string().regex(/^[0-9a-f]{24}$/, 'This is not an item ID');

/** Body of POST .../outfits/:index/swap: which piece to find others for. */
export const FindSwapsSchema = z.strictObject({ replace: ItemIdSchema });
/** Its answer: items that can take the place of the piece, best first. */
export const SwapOptionsSchema = z.strictObject({ data: z.array(ItemSchema) });
export type SwapOptions = z.infer<typeof SwapOptionsSchema>;
/** Body of PATCH .../outfits/:index: puts one item in the place of another. */
export const SwapSchema = z.strictObject({ replace: ItemIdSchema, with: ItemIdSchema });
export type Swap = z.infer<typeof SwapSchema>;

/** Query of GET /recommendations. */
export const ListRecommendationsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(30).default(10),
  cursor: z.string().min(1).max(200).optional(),
});
export type ListRecommendationsQuery = z.infer<typeof ListRecommendationsQuerySchema>;

/** Answer of GET /recommendations, latest first. */
export const RecommendationPageSchema = PaginatedSchema(RecommendationSchema);
export type RecommendationPage = z.infer<typeof RecommendationPageSchema>;
