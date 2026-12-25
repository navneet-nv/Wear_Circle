import {
  ITEM_RECOVERY_DAYS,
  type ItemAttributes,
  type ItemFailureReason,
  type ListItemsQuery,
  type UpdateItem,
} from '@wearwise/shared';
import mongoose, { type QueryFilter } from 'mongoose';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import { ItemModel, type ItemAiMetadata, type ItemDoc, type ItemImage } from './item.model.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

/** Every query on live items starts here, so none can forget the owner or the soft delete. */
const live = (userId: string) => ({ userId, deletedAt: null });

/** Deleted items that can still be restored. Older ones are only waiting to be purged. */
const recoverable = (userId: string, now: Date) => ({
  userId,
  deletedAt: mongoose.trusted({ $gt: new Date(now.getTime() - ITEM_RECOVERY_DAYS * DAY_MS) }),
});

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Matches words the user typed. "nehru jacket" also finds the category `nehru_jacket`. */
function textPattern(text: string): string {
  return text.split(/\s+/).map(escapeRegex).join('[\\s_]+');
}

function toFilter(userId: string, query: Omit<ListItemsQuery, 'limit'>): QueryFilter<ItemDoc> {
  const filter: QueryFilter<ItemDoc> = {
    ...live(userId),
    status: query.status ?? mongoose.trusted({ $ne: 'archived' }),
  };
  if (query.slot) filter['attributes.slot'] = query.slot;
  if (query.category) filter['attributes.category'] = query.category;
  if (query.occasion) filter['attributes.occasions'] = query.occasion;
  if (query.color) {
    // Whole words: "blue" finds "navy blue", but "red" does not find "coloured"
    filter['attributes.colors.name'] = new RegExp(`\\b${textPattern(query.color)}\\b`, 'i');
  }

  const and: QueryFilter<ItemDoc>[] = [];
  if (query.q) {
    const pattern = new RegExp(textPattern(query.q), 'i');
    and.push({
      $or: [
        { 'attributes.name': pattern },
        { 'attributes.category': pattern },
        { 'attributes.styleTags': pattern },
        { 'attributes.description': pattern },
      ],
    });
  }
  if (query.cursor) {
    const { createdAt, id } = decodeCursor(query.cursor);
    and.push({
      $or: [
        { createdAt: mongoose.trusted({ $lt: createdAt }) },
        { createdAt, _id: mongoose.trusted({ $lt: new mongoose.Types.ObjectId(id) }) },
      ],
    });
  }
  if (and.length > 0) filter.$and = and;
  return filter;
}

export async function create(userId: string, data: { image: ItemImage }): Promise<ItemDoc> {
  const item = await ItemModel.create({ userId, image: data.image });
  return item.toObject();
}

export async function findById(userId: string, itemId: string): Promise<ItemDoc | null> {
  return ItemModel.findOne({ ...live(userId), _id: itemId }).lean<ItemDoc>();
}

/** The live item made from this photo, if there is one. */
export async function findByPublicId(userId: string, publicId: string): Promise<ItemDoc | null> {
  return ItemModel.findOne({ ...live(userId), 'image.publicId': publicId }).lean<ItemDoc>();
}

export async function countLive(userId: string): Promise<number> {
  return ItemModel.countDocuments(live(userId));
}

export async function list(
  userId: string,
  { limit, ...query }: ListItemsQuery,
): Promise<{ items: ItemDoc[]; nextCursor: string | null }> {
  // One extra row tells us whether another page exists, without a count query
  const rows = await ItemModel.find(toFilter(userId, query))
    .sort(NEWEST_FIRST)
    .limit(limit + 1)
    .lean<ItemDoc[]>();

  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const hasMore = rows.length > limit;
  return {
    items,
    nextCursor:
      hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last._id.toString() }) : null,
  };
}

function toUpdate(patch: UpdateItem) {
  const set: Record<string, unknown> = {};
  const unset: Record<string, 1> = {};
  const assign = (path: string, value: unknown) => {
    if (value === null) unset[path] = 1;
    else if (value !== undefined) set[path] = value;
  };

  for (const [key, value] of Object.entries(patch.attributes ?? {})) {
    assign(`attributes.${key}`, value);
  }
  for (const [key, value] of Object.entries(patch.purchase ?? {})) {
    assign(`purchase.${key}`, value);
  }
  if (patch.attributes) set['attributesSource'] = 'user_edited';
  if (patch.archived !== undefined) set['status'] = patch.archived ? 'archived' : 'ready';
  return { $set: set, $unset: unset };
}

/**
 * Returns null when nothing matched: the item is not this user's, is deleted, or is not in a
 * state that allows the change (attributes need an analysed item; archiving needs a ready one).
 */
export async function update(
  userId: string,
  itemId: string,
  patch: UpdateItem,
): Promise<ItemDoc | null> {
  const filter: QueryFilter<ItemDoc> = { ...live(userId), _id: itemId };
  if (patch.attributes) filter['attributes.slot'] = mongoose.trusted({ $exists: true });
  if (patch.archived !== undefined) {
    filter.status = mongoose.trusted({ $in: ['ready', 'archived'] });
  }
  return ItemModel.findOneAndUpdate(filter, toUpdate(patch), {
    returnDocument: 'after',
    runValidators: true,
  }).lean<ItemDoc>();
}

/**
 * Worker only: stores what the AI saw. The check for user edits is part of the query, so an edit
 * made while the AI was still working is never overwritten.
 */
export async function setAnalysis(
  userId: string,
  itemId: string,
  analysis: { attributes: ItemAttributes; ai: ItemAiMetadata },
  options: { overwriteUserEdits?: boolean } = {},
): Promise<ItemDoc | null> {
  const filter: QueryFilter<ItemDoc> = { ...live(userId), _id: itemId };
  if (!options.overwriteUserEdits) filter.attributesSource = 'ai';
  return ItemModel.findOneAndUpdate(
    filter,
    { $set: { attributes: analysis.attributes, ai: analysis.ai, attributesSource: 'ai' } },
    { returnDocument: 'after', runValidators: true },
  ).lean<ItemDoc>();
}

/**
 * Worker only: stores the embedding and makes the item ready; an archived one stays archived. Null
 * when the item changed after it was read, because the embedding would describe the old version.
 */
export async function setEmbedding(
  userId: string,
  item: Pick<ItemDoc, '_id' | 'status' | 'updatedAt'>,
  data: { embedding: number[]; embeddingModel: string },
): Promise<ItemDoc | null> {
  const status = item.status === 'archived' ? 'archived' : 'ready';
  return ItemModel.findOneAndUpdate(
    { ...live(userId), _id: item._id, updatedAt: item.updatedAt },
    { $set: { ...data, status }, $unset: { failureReason: 1, requeuedAt: 1 } },
    { returnDocument: 'after' },
  ).lean<ItemDoc>();
}

/** Worker only. Items that are not being processed stay as they are: a ready one is still good. */
export async function markFailed(
  userId: string,
  itemId: string,
  failureReason: ItemFailureReason,
): Promise<void> {
  await ItemModel.updateOne(
    { ...live(userId), _id: itemId, status: 'processing' },
    { $set: { status: 'failed', failureReason }, $unset: { requeuedAt: 1 } },
  );
}

export type StuckItem = { userId: string; itemId: string; since: Date; requeued: boolean };

/**
 * Worker only, and the one query that looks at all users: nobody asks for it, the clock does. It
 * returns IDs and nothing a user wrote. Never call it from a request.
 */
export async function findStuck(before: Date, limit: number): Promise<StuckItem[]> {
  const items = await ItemModel.find({
    status: 'processing',
    deletedAt: null,
    updatedAt: mongoose.trusted({ $lt: before }),
  })
    .sort({ updatedAt: 1 })
    .limit(limit)
    .select({ userId: 1, updatedAt: 1, requeuedAt: 1 })
    .lean<Pick<ItemDoc, '_id' | 'userId' | 'updatedAt' | 'requeuedAt'>[]>();
  return items.map((item) => ({
    userId: item.userId.toString(),
    itemId: item._id.toString(),
    since: item.updatedAt,
    requeued: item.requeuedAt !== undefined,
  }));
}

/** Worker only. Also restarts the clock, because it counts as a change. */
export async function markRequeued(userId: string, itemId: string): Promise<void> {
  await ItemModel.updateOne(
    { ...live(userId), _id: itemId, status: 'processing' },
    { $set: { requeuedAt: new Date() } },
  );
}

/** Hides the item everywhere except "Recently deleted". False if there was nothing to delete. */
export async function softDelete(
  userId: string,
  itemId: string,
  now = new Date(),
): Promise<boolean> {
  const result = await ItemModel.updateOne(
    { ...live(userId), _id: itemId },
    { $set: { deletedAt: now } },
  );
  return result.modifiedCount === 1;
}

/** "Recently deleted", most recently deleted first. */
export async function listDeleted(userId: string, now = new Date()): Promise<ItemDoc[]> {
  return ItemModel.find(recoverable(userId, now))
    .sort({ deletedAt: -1, _id: -1 })
    .lean<ItemDoc[]>();
}

/** Brings a recently deleted item back exactly as it was. */
export async function restore(
  userId: string,
  itemId: string,
  now = new Date(),
): Promise<ItemDoc | null> {
  return ItemModel.findOneAndUpdate(
    { ...recoverable(userId, now), _id: itemId },
    { $unset: { deletedAt: 1 } },
    { returnDocument: 'after' },
  ).lean<ItemDoc>();
}
