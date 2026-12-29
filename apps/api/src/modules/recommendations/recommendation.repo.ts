import type { ListRecommendationsQuery, Rating, RecommendRequest } from '@wearcircle/shared';
import mongoose, { type QueryFilter } from 'mongoose';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import type { Suggestion } from './engine.ts';
import { mainItems } from './outfit.ts';
import {
  RecommendationModel,
  type OutfitDoc,
  type RecommendationDoc,
} from './recommendation.model.ts';
import type { ExplainedOutfit } from './reranker.ts';

const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

const toOutfitDoc = (outfit: ExplainedOutfit) => ({
  itemIds: [...mainItems(outfit), ...outfit.accessories].map(({ id }) => id),
  template: outfit.template,
  title: outfit.title,
  reason: outfit.reason,
  score: outfit.score.total,
  scoreBreakdown: outfit.score.breakdown,
});

export async function create(
  userId: string,
  { date, ...input }: RecommendRequest,
  { occasion, outfits, missingAdvice, engine }: Suggestion,
): Promise<RecommendationDoc> {
  const recommendation = await RecommendationModel.create({
    userId,
    input: { ...input, ...(date && { date: new Date(date) }) },
    occasion,
    outfits: outfits.map(toOutfitDoc),
    ...(missingAdvice && { missingAdvice }),
    engine,
  });
  return recommendation.toObject();
}

export async function findById(userId: string, id: string): Promise<RecommendationDoc | null> {
  return RecommendationModel.findOne({ userId, _id: id }).lean<RecommendationDoc>();
}

export async function list(
  userId: string,
  { limit, cursor }: ListRecommendationsQuery,
): Promise<{ recommendations: RecommendationDoc[]; nextCursor: string | null }> {
  const filter: QueryFilter<RecommendationDoc> = { userId };
  if (cursor) {
    const { createdAt, id } = decodeCursor(cursor);
    filter.$or = [
      { createdAt: mongoose.trusted({ $lt: createdAt }) },
      { createdAt, _id: mongoose.trusted({ $lt: new mongoose.Types.ObjectId(id) }) },
    ];
  }
  // One extra row tells us whether another page exists, without a count query
  const rows = await RecommendationModel.find(filter)
    .sort(NEWEST_FIRST)
    .limit(limit + 1)
    .lean<RecommendationDoc[]>();

  const recommendations = rows.slice(0, limit);
  const last = recommendations.at(-1);
  const hasMore = rows.length > limit;
  return {
    recommendations,
    nextCursor:
      hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last._id.toString() }) : null,
  };
}

/** Null takes the rating back. Returns null when there is no such outfit. */
export async function setRating(
  userId: string,
  id: string,
  { index, value }: { index: number; value: Rating | null },
): Promise<RecommendationDoc | null> {
  const path = `outfits.${index}.rating`;
  return RecommendationModel.findOneAndUpdate(
    { userId, _id: id, [`outfits.${index}`]: mongoose.trusted({ $exists: true }) },
    value === null ? { $unset: { [path]: 1 } } : { $set: { [path]: value } },
    { returnDocument: 'after', runValidators: true },
  ).lean<RecommendationDoc>();
}

export async function setComment(
  userId: string,
  id: string,
  comment: string,
): Promise<RecommendationDoc | null> {
  return RecommendationModel.findOneAndUpdate(
    { userId, _id: id },
    { $set: { comment } },
    { returnDocument: 'after' },
  ).lean<RecommendationDoc>();
}

/**
 * Puts a new outfit in the place of an old one. Its rating goes with the old one. Returns null when
 * the old one is no longer there, because it was changed somewhere else meanwhile.
 */
export async function replaceOutfit(
  userId: string,
  id: string,
  { index, before, after }: { index: number; before: OutfitDoc; after: ExplainedOutfit },
): Promise<RecommendationDoc | null> {
  return RecommendationModel.findOneAndUpdate(
    { userId, _id: id, [`outfits.${index}.itemIds`]: before.itemIds },
    { $set: { [`outfits.${index}`]: toOutfitDoc(after) } },
    { returnDocument: 'after', runValidators: true },
  ).lean<RecommendationDoc>();
}

/** The latest answers in which the user rated something. */
export async function findRated(
  userId: string,
  limit: number,
): Promise<Pick<RecommendationDoc, '_id' | 'outfits'>[]> {
  return RecommendationModel.find({
    userId,
    'outfits.rating': mongoose.trusted({ $exists: true }),
  })
    .sort(NEWEST_FIRST)
    .limit(limit)
    .select({ outfits: 1 })
    .lean<Pick<RecommendationDoc, '_id' | 'outfits'>[]>();
}

/** Everything of this user, for the export. */
export async function findAll(userId: string): Promise<RecommendationDoc[]> {
  return RecommendationModel.find({ userId }).sort(NEWEST_FIRST).lean<RecommendationDoc[]>();
}

/** Worker only: part of deleting the account. */
export async function removeAll(userId: string): Promise<void> {
  await RecommendationModel.deleteMany({ userId });
}
