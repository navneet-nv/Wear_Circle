import { describe, expect, it } from 'vitest';
import { CATEGORIES, SLOTS } from '../src/index.ts';

describe('taxonomy', () => {
  it('defines categories for every slot and no others', () => {
    expect(Object.keys(CATEGORIES).sort()).toEqual([...SLOTS].sort());
  });

  it('puts every category in exactly one slot', () => {
    const all = SLOTS.flatMap((slot) => [...CATEGORIES[slot]]);
    expect(new Set(all).size).toBe(all.length);
  });
});
