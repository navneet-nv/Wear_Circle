import { describe, expect, it } from 'vitest';
import { listWords, SLOTS, wardrobeGap, type Slot } from '../src/index.ts';

const counts = (...slots: Slot[]) =>
  Object.fromEntries(SLOTS.map((slot) => [slot, slots.includes(slot) ? 1 : 0])) as Record<
    Slot,
    number
  >;

describe('wardrobeGap', () => {
  it.each<[Slot[], string | null]>([
    [[], 'a top, a bottom and a pair of shoes'],
    [['top'], 'a bottom and a pair of shoes'],
    [['top', 'bottom'], 'a pair of shoes'],
    [['one_piece'], 'a pair of shoes'],
    [['footwear', 'bottom', 'outerwear', 'accessory'], 'a top'],
    [['top', 'bottom', 'footwear'], null],
    [['one_piece', 'footwear'], null],
  ])('with %j it is %j', (slots, expected) => {
    expect(wardrobeGap(counts(...slots))).toBe(expected);
  });
});

describe('listWords', () => {
  it('joins words the way people do', () => {
    expect([[], ['a'], ['a', 'b'], ['a', 'b', 'c']].map(listWords)).toEqual([
      '',
      'a',
      'a and b',
      'a, b and c',
    ]);
  });
});
