import type { Category, OccasionType } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import { isRuledOut } from '../../src/modules/recommendations/item-rules.ts';
import { isFestive, isTaggedFor } from '../../src/modules/recommendations/occasion-traits.ts';
import { occasion, piece, type ColorName } from '../helpers/outfits.ts';

const wedding = occasion({ occasionType: 'wedding', formalityTarget: { min: 4, max: 5 } });

describe('isRuledOut', () => {
  it.each<Category>(['shorts', 'track_pants', 'slippers', 'sports_shoes'])(
    'never allows %s at a wedding, but does at a haldi',
    (category) => {
      // Even when the AI thought it was formal
      const { attributes } = piece(category, { formality: 5 });
      expect(isRuledOut(attributes, wedding)).toBe(true);
      const haldi = { ...wedding, formalityTarget: { min: 2, max: 3 } as const };
      expect(isRuledOut(attributes, haldi)).toBe(false);
    },
  );

  it.each<[ColorName, boolean]>([
    ['red', true],
    ['yellow', true],
    ['pink', true],
    ['white', false],
    ['black', false],
    ['maroon', false],
  ])('at a funeral, %s clothes are ruled out: %s', (color, expected) => {
    const funeral = occasion({ occasionType: 'funeral', formalityTarget: { min: 2, max: 3 } });
    expect(isRuledOut(piece('kurta', { color }).attributes, funeral)).toBe(expected);
    expect(isRuledOut(piece('kurta', { color }).attributes, wedding)).toBe(false);
  });

  it.each(['summer', 'monsoon'] as const)('never allows winter clothes in %s', (season) => {
    const hot = occasion({ season });
    expect(isRuledOut(piece('sweater', { warmth: 4 }).attributes, hot)).toBe(true);
    expect(isRuledOut(piece('jacket', { warmth: 5 }).attributes, hot)).toBe(true);
    // A blazer has to be possible at a wedding in May, and boots or a bag do not matter
    expect(isRuledOut(piece('blazer', { warmth: 3 }).attributes, hot)).toBe(false);
    expect(isRuledOut(piece('boots', { warmth: 5 }).attributes, hot)).toBe(false);
    for (const cold of ['winter', 'all'] as const) {
      const { attributes } = piece('sweater', { warmth: 4 });
      expect(isRuledOut(attributes, occasion({ season: cold }))).toBe(false);
    }
  });

  it.each<[OccasionType, Category, boolean]>([
    ['religious_ceremony', 'shorts', true],
    ['office', 'crop_top', true],
    ['interview', 'tank_top', true],
    ['funeral', 'crop_top', true],
    ['party', 'crop_top', false],
    ['office', 'tshirt', false],
    // Nobody goes to the gym in a saree or in heels
    ['sports', 'saree', true],
    ['sports', 'dress', true],
    ['sports', 'heels', true],
    ['sports', 'kolhapuris', true],
    ['sports', 'sneakers', false],
    ['sports', 'track_pants', false],
  ])('for %s, %s is ruled out: %s', (occasionType, category, expected) => {
    const wanted = occasion({ occasionType, formalityTarget: { min: 2, max: 3 } });
    expect(isRuledOut(piece(category).attributes, wanted)).toBe(expected);
  });

  it('never allows a colour the user does not want', () => {
    const noBlack = occasion({ avoidColors: ['black'] });
    expect(isRuledOut(piece('shirt', { color: 'black' }).attributes, noBlack)).toBe(true);
    expect(isRuledOut(piece('shirt', { color: 'navy' }).attributes, noBlack)).toBe(false);
  });
});

describe('isTaggedFor', () => {
  it.each<[OccasionType, OccasionType, boolean]>([
    ['wedding', 'wedding', true],
    ['reception', 'wedding', true],
    ['festival', 'religious_ceremony', true],
    ['office', 'interview', true],
    ['casual_outing', 'date', true],
    ['religious_ceremony', 'funeral', true],
    ['party', 'wedding', false],
    ['date', 'casual_outing', false],
  ])('an item for %s suits %s: %s', (tag, occasionType, expected) => {
    expect(isTaggedFor({ occasions: [tag] }, occasionType)).toBe(expected);
  });

  it('is false for an item without tags', () => {
    expect(isTaggedFor({ occasions: [] }, 'party')).toBe(false);
  });
});

it('knows which occasions are festive', () => {
  expect((['wedding', 'reception', 'engagement', 'festival'] as const).every(isFestive)).toBe(true);
  expect((['office', 'party', 'funeral'] as const).some(isFestive)).toBe(false);
});
