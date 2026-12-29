import {
  ITEM_RECOVERY_DAYS,
  type ItemAttributes,
  type ItemFailureReason,
  type ListItemsQuery,
  type UpdateItem,
} from '@wearcircle/shared';
import mongoose, { type QueryFilter } from 'mongoose';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import { ItemModel, type ItemAiMetadata, type ItemDoc, type ItemImage } from './item.model.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

/** Every query on live items starts here, so none can forget the owner or the soft delete. */
export const live = (userId: string) => ({ userId, deletedAt: null });

const recoveryLimit = (now: Date) => new Date(now.getTime() - ITEM_RECOVERY_DAYS * DAY_MS);

/** Deleted items that can still be restored. */
const recoverable = (userId: string, now: Date) => ({
  userId,
  deletedAt: mongoose.trusted({ $gt: recoveryLimit(now) }),
});

/** Deleted items that nobody can restore any more: exactly those that are not recoverable. */
const expired = (now: Date) => ({ deletedAt: mongoose.trusted({ $lte: recoveryLimit(now) }) });

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Matches words the user typed. "nehru jacket" also finds the category `nehru_jacket`, and "grey"
 * finds "gray": the AI may use either spelling.
 */
function textPattern(text: string): string {
  const pattern = text.split(/\s+/).map(escapeRegex).join('[\\s_]+');
  return pattern.replace(/gr[ae]y/gi, 'gr[ae]y');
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

/** Those of the items that still exist, archived ones included. In no particular order. */
export async function findByIds(userId: string, itemIds: string[]): Promise<ItemDoc[]> {
  return ItemModel.find({ ...live(userId), _id: mongoose.trusted({ $in: itemIds }) }).lean<
    ItemDoc[]
  >();
}

export type WearStats = { itemId: string; wearCount: number; lastWornAt?: Date };

/**
 * Stores how often items were worn, deleted ones included, because they can come back. It is not a
 * change of the item itself: an embedding that is on its way must still fit.
 */
export async function setStats(userId: string, stats: WearStats[]): Promise<void> {
  if (stats.length === 0) return;
  await ItemModel.bulkWrite(
    stats.map(({ itemId, wearCount, lastWornAt }) => ({
      updateOne: {
        filter: { userId, _id: itemId },
        update: { $set: { stats: { wearCount, ...(lastWornAt && { lastWornAt }) } } },
        timestamps: false,
      },
    })),
  );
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
 * state that allows the change. Attributes need an item that has some and is not being analysed right
 * now; archiving needs a ready one.
 */
export async function update(
  userId: string,
  itemId: string,
  patch: UpdateItem,
): Promise<ItemDoc | null> {
  const filter: QueryFilter<ItemDoc> = { ...live(userId), _id: itemId };
  if (patch.attributes) {
    filter['attributes.slot'] = mongoose.trusted({ $exists: true });
    filter.status = mongoose.trusted({ $ne: 'processing' });
  }
  if (patch.archived !== undefined) {
    filter.status = mongoose.trusted({ $in: ['ready', 'archived'] });
  }
  return ItemModel.findOneAndUpdate(filter, toUpdate(patch), {
    returnDocument: 'after',
    runValidators: true,
  }).lean<ItemDoc>();
}

/**
 * Sends an analysed or failed item back to the AI. Null when nothing matched: not this user's,
 * deleted, archived, already being analysed, or edited by the user and not forced.
 */
export async function startAnalysis(
  userId: string,
  itemId: string,
  { force }: { force: boolean },
): Promise<ItemDoc | null> {
  const filter: QueryFilter<ItemDoc> = {
    ...live(userId),
    _id: itemId,
    status: mongoose.trusted({ $in: ['ready', 'failed'] }),
  };
  if (!force) filter.attributesSource = 'ai';
  return ItemModel.findOneAndUpdate(
    filter,
    { $set: { status: 'processing' }, $unset: { failureReason: 1, requeuedAt: 1 } },
    { returnDocument: 'after' },
  ).lean<ItemDoc>();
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

/**
 * Worker only: ends an analysis without a result. An item that was usable before is usable again,
 * with its earlier attributes and the reason as a note; only a new one becomes failed. Items that
 * are not being processed stay as they are.
 */
export async function markFailed(
  userId: string,
  itemId: string,
  failureReason: ItemFailureReason,
): Promise<void> {
  const processing = { ...live(userId), _id: itemId, status: 'processing' as const };
  const wasReady = { ...processing, embedding: mongoose.trusted({ $exists: true }) };
  const end = (status: 'ready' | 'failed') => ({
    $set: { status, failureReason },
    $unset: { requeuedAt: 1 },
  });
  const { matchedCount } = await ItemModel.updateOne(wasReady, end('ready'));
  if (matchedCount === 0) await ItemModel.updateOne(processing, end('failed'));
}

export type StuckItem = { userId: string; itemId: string; since: Date; requeued: boolean };

/**
 * Worker only. This, findExpired and findDeleted of the users are the only queries that look at all
 * users: nobody asks for them, the clock does. They return IDs and nothing a user wrote. Never call them from a request.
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

/** True for an item this user has deleted, whether or not it can still be restored. */
export async function isDeleted(userId: string, itemId: string): Promise<boolean> {
  const filter = { userId, _id: itemId, deletedAt: mongoose.trusted({ $ne: null }) };
  return (await ItemModel.exists(filter)) !== null;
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

/** Worker only, for all users: see findStuck. Items whose recovery time is over, oldest first. */
export async function findExpired(
  limit: number,
  now = new Date(),
): Promise<{ userId: string; itemId: string }[]> {
  const items = await ItemModel.find(expired(now))
    .sort({ deletedAt: 1 })
    .limit(limit)
    .select({ userId: 1 })
    .lean<Pick<ItemDoc, '_id' | 'userId'>[]>();
  return items.map((item) => ({ userId: item.userId.toString(), itemId: item._id.toString() }));
}

/** Worker only: the photo of an item that may be removed for good. Null while it may not. */
export async function findExpiredPhoto(
  userId: string,
  itemId: string,
  now = new Date(),
): Promise<string | null> {
  const item = await ItemModel.findOne({ ...expired(now), userId, _id: itemId }).lean<ItemDoc>();
  return item?.image.publicId ?? null;
}

/** Worker only: removes the item for good. Checks the date again, because this cannot be undone. */
export async function purge(userId: string, itemId: string, now = new Date()): Promise<void> {
  await ItemModel.deleteOne({ ...expired(now), userId, _id: itemId });
}

/** Everything of this user, for the export: archived and deleted ones as well. */
export async function findAll(userId: string): Promise<ItemDoc[]> {
  return ItemModel.find({ userId }).sort(NEWEST_FIRST).lean<ItemDoc[]>();
}

/** Worker only: part of deleting the account. */
export async function removeAll(userId: string): Promise<void> {
  await ItemModel.deleteMany({ userId });
}
