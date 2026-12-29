import {
  AUDIENCES,
  COMFORT_PRIORITIES,
  ENGINE_MODES,
  OCCASION_SETTINGS,
  OCCASION_TYPES,
  OUTFIT_TEMPLATES,
  SCORE_POINTS,
  SEASONS,
  TIMES_OF_DAY,
  type OutfitTemplate,
  type ParsedOccasion,
  type Rating,
  type RecommendRequest,
  type ScorePart,
} from '@wearcircle/shared';
import { model, Schema, type Types } from 'mongoose';
import type { EngineInfo } from './engine.ts';

export type OutfitDoc = {
  /** Clothes first, accessories last. */
  itemIds: Types.ObjectId[];
  template: OutfitTemplate;
  title: string;
  reason: string;
  score: number;
  scoreBreakdown: Record<ScorePart, number>;
  /** Lives on the outfit, so it goes when a swap makes it a different one. */
  rating?: Rating;
};

export type RecommendationDoc = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  input: Omit<RecommendRequest, 'date'> & { date?: Date };
  occasion: ParsedOccasion;
  outfits: OutfitDoc[];
  missingAdvice?: string;
  engine: EngineInfo;
  comment?: string;
  createdAt: Date;
  updatedAt: Date;
};

const noId = { _id: false };
const text = { type: String, required: true };
const oneOf = (values: readonly string[]) => ({ type: String, enum: values, required: true });
const level = { type: Number, min: 1, max: 5, required: true };
const points = Object.fromEntries(
  Object.keys(SCORE_POINTS).map((part) => [part, { type: Number, required: true }]),
);

const recommendationSchema = new Schema<RecommendationDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    input: {
      type: new Schema(
        {
          text,
          date: Date,
          timeOfDay: { type: String, enum: TIMES_OF_DAY },
          city: String,
          setting: { type: String, enum: OCCASION_SETTINGS },
        },
        noId,
      ),
      required: true,
    },
    occasion: {
      type: new Schema(
        {
          occasionType: oneOf(OCCASION_TYPES),
          formalityTarget: { type: new Schema({ min: level, max: level }, noId), required: true },
          setting: oneOf([...OCCASION_SETTINGS, 'unknown']),
          timeOfDay: oneOf([...TIMES_OF_DAY, 'unknown']),
          season: oneOf(SEASONS),
          audience: oneOf(AUDIENCES),
          culturalContext: String,
          dressCodeNotes: String,
          preferColors: [String],
          avoidColors: [String],
          comfortPriority: oneOf(COMFORT_PRIORITIES),
          summary: text,
        },
        noId,
      ),
      required: true,
    },
    outfits: [
      new Schema(
        {
          itemIds: [{ type: Schema.Types.ObjectId, ref: 'Item' }],
          template: oneOf(OUTFIT_TEMPLATES),
          title: text,
          reason: text,
          score: { type: Number, required: true },
          scoreBreakdown: { type: new Schema(points, noId), required: true },
          rating: { type: Number, enum: [1, -1] },
        },
        noId,
      ),
    ],
    missingAdvice: String,
    comment: String,
    engine: {
      type: new Schema(
        {
          mode: oneOf(ENGINE_MODES),
          occasionSource: oneOf(['llm', 'rules']),
          promptVersion: text,
          latencyMs: { type: Number, required: true },
          model: String,
          tokensIn: Number,
          tokensOut: Number,
        },
        noId,
      ),
      required: true,
    },
  },
  { timestamps: true, strict: 'throw' },
);

recommendationSchema.index({ userId: 1, createdAt: -1 });

export const RecommendationModel = model<RecommendationDoc>(
  'Recommendation',
  recommendationSchema,
  'recommendations',
);
