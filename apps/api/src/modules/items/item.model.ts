import {
  FITS,
  ITEM_FAILURE_REASONS,
  ITEM_STATUSES,
  OCCASION_TYPES,
  PATTERNS,
  SEASONS,
  SLOTS,
  type ItemAttributes,
  type ItemFailureReason,
  type ItemStatus,
} from '@wearcircle/shared';
import { model, Schema, type Types } from 'mongoose';

export type ItemImage = {
  publicId: string;
  secureUrl: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
};

export type ItemAiMetadata = {
  model: string;
  promptVersion: string;
  confidence: number;
  analysedAt: Date;
};

export type ItemDoc = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  status: ItemStatus;
  /** On a ready item: why the last re-analysis failed. */
  failureReason?: ItemFailureReason;
  image: ItemImage;
  /** Missing until the photo has been analysed. */
  attributes?: ItemAttributes;
  attributesSource: 'ai' | 'user_edited';
  ai?: ItemAiMetadata;
  /** Large, so queries leave it out unless they ask for it. */
  embedding?: number[];
  embeddingModel?: string;
  purchase?: { date?: Date; priceInr?: number; store?: string };
  stats: { wearCount: number; lastWornAt?: Date };
  /** Set when the item got stuck and its analysis was queued a second time. */
  requeuedAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const noId = { _id: false };
const fivePointScale = { type: Number, enum: [1, 2, 3, 4, 5], required: true };

const attributesSchema = new Schema(
  {
    name: { type: String, required: true },
    slot: { type: String, enum: SLOTS, required: true },
    category: { type: String, required: true },
    subcategory: String,
    colors: [new Schema({ name: String, hex: String, share: Number }, noId)],
    pattern: { type: String, enum: PATTERNS, required: true },
    material: String,
    fit: { type: String, enum: FITS },
    formality: fivePointScale,
    warmth: fivePointScale,
    seasons: [{ type: String, enum: SEASONS }],
    occasions: [{ type: String, enum: OCCASION_TYPES }],
    styleTags: [String],
    description: { type: String, required: true },
  },
  noId,
);

const itemSchema = new Schema<ItemDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ITEM_STATUSES, default: 'processing' },
    failureReason: { type: String, enum: ITEM_FAILURE_REASONS },
    image: {
      publicId: { type: String, required: true },
      secureUrl: { type: String, required: true },
      width: { type: Number, required: true },
      height: { type: Number, required: true },
      bytes: { type: Number, required: true },
      format: { type: String, required: true },
    },
    attributes: attributesSchema,
    attributesSource: { type: String, enum: ['ai', 'user_edited'], default: 'ai' },
    ai: new Schema(
      { model: String, promptVersion: String, confidence: Number, analysedAt: Date },
      noId,
    ),
    embedding: { type: [Number], default: undefined, select: false },
    embeddingModel: String,
    purchase: new Schema({ date: Date, priceInr: Number, store: String }, noId),
    stats: {
      wearCount: { type: Number, default: 0 },
      lastWornAt: Date,
    },
    requeuedAt: Date,
    deletedAt: Date,
  },
  { timestamps: true, strict: 'throw' },
);

itemSchema.index({ userId: 1, status: 1, 'attributes.slot': 1 });
itemSchema.index({ userId: 1, createdAt: -1 });
itemSchema.index({ 'image.publicId': 1 }, { unique: true });
// Both are for the sweep over all users. Few items are being processed or deleted, so they stay tiny.
itemSchema.index({ updatedAt: 1 }, { partialFilterExpression: { status: 'processing' } });
itemSchema.index({ deletedAt: 1 }, { sparse: true });

export const ItemModel = model<ItemDoc>('Item', itemSchema, 'items');
