import type { ListWearLogsQuery, OccasionType } from '@wearcircle/shared';
import mongoose, { type QueryFilter, type Types } from 'mongoose';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import type { WearStats } from '../items/item.repo.ts';
import { WearLogModel, type WearLogDoc } from './wear-log.model.ts';

const LATEST_DAY_FIRST = { wornOn: -1, _id: -1 } as const;

export const itemsKeyOf = (itemIds: (string | Types.ObjectId)[]): string =>
  itemIds.map(String).toSorted().join('+');

type NewWearLog = {
  itemIds: Types.ObjectId[];
  wornOn: Date;
  occasionType: OccasionType;
  recommendationId: Types.ObjectId;
  outfitIndex: number;
};

/** Safe to repeat. The same clothes on the same day stay one entry, which follows the last answer. */
export async function save(
  userId: string,
  { itemIds, wornOn, ...origin }: NewWearLog,
): Promise<WearLogDoc> {
  return WearLogModel.findOneAndUpdate(
    { userId, wornOn, itemsKey: itemsKeyOf(itemIds) },
    { $set: origin, $setOnInsert: { itemIds } },
    { upsert: true, returnDocument: 'after', runValidators: true },
  )
    .orFail()
    .lean<WearLogDoc>();
}

/** Returns what was removed, or null when there was nothing. */
export async function remove(userId: string, id: string): Promise<WearLogDoc | null> {
  return WearLogModel.findOneAndDelete({ userId, _id: id }).lean<WearLogDoc>();
}

export async function list(
  userId: string,
  { limit, cursor }: ListWearLogsQuery,
): Promise<{ logs: WearLogDoc[]; nextCursor: string | null }> {
  const filter: QueryFilter<WearLogDoc> = { userId };
  if (cursor) {
    const { createdAt: wornOn, id } = decodeCursor(cursor);
    filter.$or = [
      { wornOn: mongoose.trusted({ $lt: wornOn }) },
      { wornOn, _id: mongoose.trusted({ $lt: new mongoose.Types.ObjectId(id) }) },
    ];
  }
  const rows = await WearLogModel.find(filter)
    .sort(LATEST_DAY_FIRST)
    .limit(limit + 1)
    .lean<WearLogDoc[]>();
  const logs = rows.slice(0, limit);
  const last = logs.at(-1);
  const hasMore = rows.length > limit;
  return {
    logs,
    nextCursor:
      hasMore && last ? encodeCursor({ createdAt: last.wornOn, id: last._id.toString() }) : null,
  };
}

/** Everything worn between two days, both included. */
export async function findBetween(userId: string, from: Date, to: Date): Promise<WearLogDoc[]> {
  return WearLogModel.find({ userId, wornOn: mongoose.trusted({ $gte: from, $lte: to }) }).lean<
    WearLogDoc[]
  >();
}

export async function findLatest(userId: string, limit: number): Promise<WearLogDoc[]> {
  return WearLogModel.find({ userId }).sort(LATEST_DAY_FIRST).limit(limit).lean<WearLogDoc[]>();
}

/** What was worn from these answers, latest day first. */
export async function findByRecommendations(
  userId: string,
  recommendationIds: Types.ObjectId[],
): Promise<WearLogDoc[]> {
  return WearLogModel.find({
    userId,
    recommendationId: mongoose.trusted({ $in: recommendationIds }),
  })
    .sort(LATEST_DAY_FIRST)
    .lean<WearLogDoc[]>();
}

/** Counted from the entries every time, so nothing can make the numbers drift. */
export async function countWears(userId: string, itemIds: string[]): Promise<WearStats[]> {
  const ids = itemIds.map((id) => new mongoose.Types.ObjectId(id));
  const rows = await WearLogModel.aggregate<{ _id: Types.ObjectId; count: number; last: Date }>([
    // Mongoose does not convert values in here, and a text never equals an ObjectId
    { $match: { userId: new mongoose.Types.ObjectId(userId), itemIds: { $in: ids } } },
    { $unwind: '$itemIds' },
    { $match: { itemIds: { $in: ids } } },
    { $group: { _id: '$itemIds', count: { $sum: 1 }, last: { $max: '$wornOn' } } },
  ]);
  const byId = new Map(rows.map((row) => [row._id.toString(), row]));
  return itemIds.map((itemId) => {
    const row = byId.get(itemId);
    return row ? { itemId, wearCount: row.count, lastWornAt: row.last } : { itemId, wearCount: 0 };
  });
}

/** Everything of this user, for the export. */
export async function findAll(userId: string): Promise<WearLogDoc[]> {
  return WearLogModel.find({ userId }).sort(LATEST_DAY_FIRST).lean<WearLogDoc[]>();
}

/** Worker only: part of deleting the account. */
export async function removeAll(userId: string): Promise<void> {
  await WearLogModel.deleteMany({ userId });
}
