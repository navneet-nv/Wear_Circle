import type { OccasionType } from '@wearcircle/shared';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadHistory } from '../../src/modules/recommendations/history.ts';
import { pairKey } from '../../src/modules/recommendations/scorer.ts';
import * as wearLogRepo from '../../src/modules/wearlogs/wear-log.repo.ts';
import { useTestDb } from '../helpers/test-db.ts';

useTestDb();

const id = () => new Types.ObjectId();
const DAY = new Date('2026-06-15');
const daysFrom = (days: number) => new Date(DAY.getTime() + days * 24 * 60 * 60 * 1000);
let me: string;
beforeEach(() => {
  me = id().toString();
});

/** Wears one item on a day and returns its ID. */
async function wore(days: number, occasionType: OccasionType = 'office', user = me) {
  const item = id();
  await wearLogRepo.save(user, {
    itemIds: [item],
    wornOn: daysFrom(days),
    occasionType,
    recommendationId: id(),
    outfitIndex: 0,
  });
  return item.toString();
}
const load = () => loadHistory(me, { day: DAY, occasionType: 'party' });

describe('loadHistory', () => {
  it.each([
    [0, true],
    [-6, true],
    [6, true],
    [-7, false],
    [7, false],
    [-30, false],
  ])('an item worn %i days away counts as worn recently: %s', async (days, expected) => {
    const item = await wore(days);
    expect((await load()).wornRecently.has(item)).toBe(expected);
  });

  it.each<[number, OccasionType, boolean]>([
    [-1, 'party', true],
    [-60, 'party', true],
    [60, 'party', true],
    [-61, 'party', false],
    [-1, 'office', false],
  ])('worn %i days away to %s: same occasion %s', async (days, occasionType, expected) => {
    const item = await wore(days, occasionType);
    expect((await load()).wornToSameOccasion.has(item)).toBe(expected);
  });

  it('knows nothing about other people', async () => {
    await wore(0, 'party', id().toString());
    const { wornRecently, wornToSameOccasion, pairRatings } = await load();
    expect([wornRecently.size, wornToSameOccasion.size, pairRatings.size]).toEqual([0, 0, 0]);
  });

  it('likes every pair that was worn together', async () => {
    const [shirt, jeans, shoes] = [id(), id(), id()];
    await wearLogRepo.save(me, {
      itemIds: [shirt, jeans, shoes],
      wornOn: daysFrom(-300),
      occasionType: 'office',
      recommendationId: id(),
      outfitIndex: 0,
    });
    const { pairRatings } = await load();
    expect(pairRatings.size).toBe(3);
    expect(pairRatings.get(pairKey(shoes.toString(), shirt.toString()))).toBe(1);
  });
});
