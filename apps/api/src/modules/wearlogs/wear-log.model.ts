import { OCCASION_TYPES, type OccasionType } from '@wearcircle/shared';
import { model, Schema, type Types } from 'mongoose';

export type WearLogDoc = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  /** Clothes first, accessories last. */
  itemIds: Types.ObjectId[];
  /** The same clothes give the same key in any order. */
  itemsKey: string;
  /** Midnight UTC of the calendar day in India. */
  wornOn: Date;
  occasionType: OccasionType;
  recommendationId: Types.ObjectId;
  outfitIndex: number;
  createdAt: Date;
  updatedAt: Date;
};

const wearLogSchema = new Schema<WearLogDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    itemIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Item' }], required: true },
    itemsKey: { type: String, required: true },
    wornOn: { type: Date, required: true },
    occasionType: { type: String, enum: OCCASION_TYPES, required: true },
    recommendationId: { type: Schema.Types.ObjectId, ref: 'Recommendation', required: true },
    outfitIndex: { type: Number, required: true },
  },
  { timestamps: true, strict: 'throw' },
);

// One entry for the same clothes on the same day, however often somebody taps. Also serves the
// history, which is sorted by day.
wearLogSchema.index({ userId: 1, wornOn: -1, itemsKey: 1 }, { unique: true });

export const WearLogModel = model<WearLogDoc>('WearLog', wearLogSchema, 'wearlogs');
