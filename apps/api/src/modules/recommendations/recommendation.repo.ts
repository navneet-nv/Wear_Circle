import type { ListRecommendationsQuery, RecommendRequest } from '@wearwise/shared';
import mongoose, { type QueryFilter } from 'mongoose';
import { decodeCursor, encodeCursor } from '../../lib/cursor.ts';
import type { Suggestion } from './engine.ts';
import { mainItems } from './outfit.ts';
import { RecommendationModel, type RecommendationDoc } from './recommendation.model.ts';

const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

export async function create(
  userId: string,
  { date, ...input }: RecommendRequest,
  { occasion, outfits, missingAdvice, engine }: Suggestion,
): Promise<RecommendationDoc> {
  const recommendation = await RecommendationModel.create({
    userId,
    input: { ...input, ...(date && { date: new Date(date) }) },
    occasion,
    outfits: outfits.map((outfit) => ({
      itemIds: [...mainItems(outfit), ...outfit.accessories].map(({ id }) => id),
      template: outfit.template,
      title: outfit.title,
      reason: outfit.reason,
      score: outfit.score.total,
      scoreBreakdown: outfit.score.breakdown,
    })),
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
