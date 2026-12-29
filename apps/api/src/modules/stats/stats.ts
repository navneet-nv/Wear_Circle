import mongoose from 'mongoose';
import { ItemModel } from '../items/item.model.ts';
import { RecommendationModel } from '../recommendations/recommendation.model.ts';
import { UserModel } from '../users/user.model.ts';
import { WearLogModel } from '../wearlogs/wear-log.model.ts';

export type Stats = {
  users: { all: number; new: number; active: number; closing: number };
  items: { all: number; new: number; failed: number };
  recommendations: {
    all: number;
    perDay: { day: string; count: number }[];
    /** Shares are between 0 and 1, and null when there is nothing to divide by. */
    fallbackShare: number | null;
    emptyShare: number | null;
    averageLatencyMs: number | null;
    tokensIn: number;
    tokensOut: number;
  };
  ratings: { up: number; down: number; upShare: number | null };
  worn: number;
};

const share = (part: number, whole: number) => (whole === 0 ? null : part / whole);

type Totals = {
  count: number;
  fallback: number;
  empty: number;
  latencyMs: number;
  tokensIn: number;
  tokensOut: number;
  up: number;
  down: number;
  users: mongoose.Types.ObjectId[];
};

const countIf = (condition: object) => ({ $sum: { $cond: [condition, 1, 0] } });
const countRatings = (value: number) => ({
  $sum: { $size: { $filter: { input: '$outfits', cond: { $eq: ['$$this.rating', value] } } } },
});

/**
 * How WearCircle is used since a day. Looks at all users, so no request may ever reach this: only the
 * `stats` script does. It returns numbers, never who or what somebody wrote.
 */
export async function collectStats(since: Date): Promise<Stats> {
  const recent = { createdAt: mongoose.trusted({ $gte: since }) };
  const inPeriod = { $match: { createdAt: { $gte: since } } };
  const live = { deletedAt: null };
  const [users, newUsers, closing, items, newItems, failed, answers, worn, totals, perDay] =
    await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments(recent),
      UserModel.countDocuments({ deletionRequestedAt: mongoose.trusted({ $exists: true }) }),
      ItemModel.countDocuments(live),
      ItemModel.countDocuments({ ...live, ...recent }),
      ItemModel.countDocuments({ ...live, status: 'failed' }),
      RecommendationModel.countDocuments(),
      WearLogModel.countDocuments(recent),
      RecommendationModel.aggregate<Totals>([
        inPeriod,
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            fallback: countIf({ $eq: ['$engine.mode', 'fallback'] }),
            empty: countIf({ $eq: [{ $size: '$outfits' }, 0] }),
            latencyMs: { $avg: '$engine.latencyMs' },
            tokensIn: { $sum: '$engine.tokensIn' },
            tokensOut: { $sum: '$engine.tokensOut' },
            up: countRatings(1),
            down: countRatings(-1),
            users: { $addToSet: '$userId' },
          },
        },
      ]),
      RecommendationModel.aggregate<{ _id: string; count: number }>([
        inPeriod,
        {
          $group: {
            _id: {
              $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

  const period = totals[0];
  const { count = 0, fallback = 0, empty = 0, up = 0, down = 0 } = period ?? {};
  return {
    users: { all: users, new: newUsers, active: period?.users.length ?? 0, closing },
    items: { all: items, new: newItems, failed },
    recommendations: {
      all: answers,
      perDay: perDay.map(({ _id, count: ofDay }) => ({ day: _id, count: ofDay })),
      fallbackShare: share(fallback, count),
      emptyShare: share(empty, count),
      averageLatencyMs: period ? Math.round(period.latencyMs) : null,
      tokensIn: period?.tokensIn ?? 0,
      tokensOut: period?.tokensOut ?? 0,
    },
    ratings: { up, down, upShare: share(up, up + down) },
    worn,
  };
}
