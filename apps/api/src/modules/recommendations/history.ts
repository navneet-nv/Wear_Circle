import type { OccasionType } from '@wearcircle/shared';
import * as wearLogRepo from '../wearlogs/wear-log.repo.ts';
import type { RecommendationDoc } from './recommendation.model.ts';
import * as recommendationRepo from './recommendation.repo.ts';
import { pairKey, type ScoreContext } from './scorer.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 7;
const SAME_OCCASION_DAYS = 60;
// Tastes change, and older opinions would only slow this down
const LATEST = 100;

type Opinion = { itemIds: string[]; value: number };

/** The average opinion on every two items that were ever part of the same outfit. */
function averageByPair(opinions: Opinion[]): Map<string, number> {
  const sums = new Map<string, { sum: number; count: number }>();
  for (const { itemIds, value } of opinions) {
    itemIds.forEach((a, index) => {
      for (const b of itemIds.slice(index + 1)) {
        const { sum, count } = sums.get(pairKey(a, b)) ?? { sum: 0, count: 0 };
        sums.set(pairKey(a, b), { sum: sum + value, count: count + 1 });
      }
    });
  }
  return new Map([...sums].map(([pair, { sum, count }]) => [pair, sum / count]));
}

const outfitKey = (recommendationId: unknown, index: number) =>
  `${String(recommendationId)}:${index}`;

function opinionsIn(rated: Pick<RecommendationDoc, '_id' | 'outfits'>[]) {
  return rated.flatMap(({ _id, outfits }) =>
    outfits.flatMap(({ rating, itemIds }, index) =>
      rating ? [{ key: outfitKey(_id, index), itemIds: itemIds.map(String), value: rating }] : [],
    ),
  );
}

/** What the wear history and the ratings of a user say about an occasion on this day. */
export async function loadHistory(
  userId: string,
  { day, occasionType }: { day: Date; occasionType: OccasionType },
): Promise<ScoreContext> {
  const daysAway = (date: Date) => Math.abs(date.getTime() - day.getTime()) / DAY_MS;
  const shift = (days: number) => new Date(day.getTime() + days * DAY_MS);
  const [around, latest, rated] = await Promise.all([
    wearLogRepo.findBetween(userId, shift(-SAME_OCCASION_DAYS), shift(SAME_OCCASION_DAYS)),
    wearLogRepo.findLatest(userId, LATEST),
    recommendationRepo.findRated(userId, LATEST),
  ]);
  const idsOf = (logs: typeof around) =>
    new Set(logs.flatMap(({ itemIds }) => itemIds.map(String)));

  const ratings = opinionsIn(rated);
  const hasRating = new Set(ratings.map(({ key }) => key));
  // Wearing something says that it is good, unless the user has said what they think of it
  const worn = latest
    .filter(
      ({ recommendationId, outfitIndex }) =>
        !hasRating.has(outfitKey(recommendationId, outfitIndex)),
    )
    .map(({ itemIds }) => ({ itemIds: itemIds.map(String), value: 1 }));
  return {
    wornRecently: idsOf(around.filter(({ wornOn }) => daysAway(wornOn) < RECENT_DAYS)),
    wornToSameOccasion: idsOf(around.filter((log) => log.occasionType === occasionType)),
    pairRatings: averageByPair([...ratings, ...worn]),
  };
}
