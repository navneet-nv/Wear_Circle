import { SCORE_POINTS, type ParsedOccasion, type ScorePart } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import type { Outfit } from '../../src/modules/recommendations/outfit.ts';
import {
  pairKey,
  scoreOutfit,
  type ScoreContext,
} from '../../src/modules/recommendations/scorer.ts';
import { noHistory, occasion, outfit, piece } from '../helpers/outfits.ts';

const shirt = piece('shirt');
const trousers = piece('trousers', { color: 'navy' });
const loafers = piece('loafers', { color: 'black' });
const plain = outfit(shirt, trousers, loafers);

/** The points an outfit gets for one part. */
const part = (
  name: ScorePart,
  look: Outfit,
  change: Partial<ParsedOccasion> = {},
  context: ScoreContext = noHistory,
) => scoreOutfit(look, occasion(change), context).breakdown[name];

describe('the total', () => {
  it('is out of 100 and the sum of its parts', () => {
    expect(Object.values(SCORE_POINTS).reduce<number>((sum, points) => sum + points, 0)).toBe(100);
    const { total, breakdown } = scoreOutfit(plain, occasion(), noHistory);
    expect(total).toBeCloseTo(Object.values(breakdown).reduce((sum, value) => sum + value, 0));
    for (const [name, value] of Object.entries(breakdown)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(SCORE_POINTS[name as ScorePart]);
    }
  });

  it('is the same every time', () => {
    const scores = Array.from({ length: 5 }, () => scoreOutfit(plain, occasion(), noHistory));
    expect(new Set(scores.map((score) => JSON.stringify(score))).size).toBe(1);
  });
});

describe('outfits that are never allowed get 0', () => {
  const wedding: Partial<ParsedOccasion> = {
    occasionType: 'wedding',
    formalityTarget: { min: 4, max: 5 },
  };
  it.each<[string, Outfit, Partial<ParsedOccasion>]>([
    ['shorts at a wedding', outfit(shirt, piece('shorts'), loafers), wedding],
    ['slippers at a wedding', outfit(piece('saree'), piece('slippers')), wedding],
    ['no shoes', { ...plain, core: [shirt, trousers] }, {}],
    ['no bottom', { ...plain, core: [shirt, loafers] }, {}],
    ['a saree with trousers', { ...plain, core: [piece('saree'), trousers, loafers] }, {}],
    ['a saree and a shirt', { ...plain, core: [piece('saree'), shirt, trousers, loafers] }, {}],
    ['mojaris with a shirt', outfit(shirt, trousers, piece('mojaris')), {}],
    [
      'a blazer over a kurta set',
      outfit(piece('kurta_pajama_set'), piece('mojaris'), piece('blazer')),
      {},
    ],
    ['a churidar with a shirt', outfit(shirt, piece('churidar'), loafers), {}],
    ['a pajama outside with a shirt', outfit(shirt, piece('pajama'), loafers), {}],
    ['two tops', { ...plain, core: [shirt, piece('polo'), trousers, loafers] }, {}],
    [
      'red at a funeral',
      outfit(piece('kurta', { color: 'red' }), trousers, loafers),
      {
        occasionType: 'funeral',
      },
    ],
    ['a disliked colour', plain, { avoidColors: ['navy'] }],
    [
      'a disliked layer',
      outfit(shirt, trousers, loafers, piece('blazer', { color: 'red' })),
      {
        avoidColors: ['red'],
      },
    ],
    [
      'a disliked accessory',
      outfit(shirt, trousers, loafers, piece('watch', { color: 'red' })),
      {
        avoidColors: ['red'],
      },
    ],
  ])('%s', (_label, look, change) => {
    const { total, breakdown } = scoreOutfit(look, occasion(change), noHistory);
    expect(total).toBe(0);
    expect(Object.values(breakdown).every((value) => value === 0)).toBe(true);
  });
});

it('allows a pajama with a T-shirt at home, and with a kurta anywhere', () => {
  const atHome = outfit(piece('tshirt'), piece('pajama'), piece('slippers'));
  const home = { occasionType: 'home', formalityTarget: { min: 1, max: 2 } } as const;
  expect(scoreOutfit(atHome, occasion(home), noHistory).total).toBeGreaterThan(0);
  const kurta = outfit(piece('kurta'), piece('pajama'), piece('kolhapuris'));
  expect(scoreOutfit(kurta, occasion(), noHistory).total).toBeGreaterThan(0);
});

describe('dress level', () => {
  const at = (formality: 1 | 2 | 3 | 4 | 5) =>
    outfit(
      piece('shirt', { formality }),
      piece('trousers', { formality }),
      piece('loafers', { formality }),
    );

  it('is best inside the target and drops quickly outside it', () => {
    const [casual, low, inside, alsoInside, high] = ([1, 2, 3, 4, 5] as const).map((level) =>
      part('formality', at(level)),
    );
    expect(inside).toBe(alsoInside);
    expect(low).toBeLessThan((inside ?? 0) / 2);
    expect(high).toBe(low);
    expect(casual).toBeLessThan(low ?? 0);
  });

  it('counts the layer too: a blazer dresses up a T-shirt', () => {
    const tee = [piece('tshirt', { formality: 2 }), trousers, loafers];
    const dressedUp = outfit(...tee, piece('blazer', { formality: 4 }));
    expect(part('formality', dressedUp)).toBeGreaterThan(part('formality', outfit(...tee)));
  });
});

describe('colour', () => {
  it('prefers colours that go together', () => {
    const clash = outfit(
      piece('shirt', { color: 'red' }),
      piece('trousers', { color: 'orange' }),
      loafers,
    );
    expect(part('color', plain)).toBeGreaterThan(part('color', clash));
  });

  it('is more forgiving at weddings and festivals', () => {
    const bright = outfit(
      piece('kurta', { color: 'pink' }),
      piece('churidar', { color: 'orange' }),
      loafers,
    );
    expect(part('color', bright, { occasionType: 'festival' })).toBeGreaterThan(
      part('color', bright, { occasionType: 'office' }),
    );
  });

  it('rewards a colour that suits the occasion, on the clothes only', () => {
    const haldi = { preferColors: ['yellow'] };
    const yellowKurta = outfit(piece('kurta', { color: 'yellow' }), trousers, loafers);
    const yellowJacket = outfit(shirt, trousers, loafers, piece('jacket', { color: 'yellow' }));
    const yellowShoes = outfit(shirt, trousers, piece('juttis', { color: 'yellow' }));
    expect(part('color', yellowKurta, haldi)).toBe(20);
    expect(part('color', yellowJacket, haldi)).toBeLessThan(15);
    expect(part('color', yellowShoes, haldi)).toBeLessThan(15);
  });

  it('ignores a wish that names no colour', () => {
    const vague = { preferColors: ['light colours', 'something bright'] };
    expect(part('color', plain, vague)).toBe(part('color', plain));
  });
});

describe('occasion tags', () => {
  it('counts the share of items made for the occasion, or for a related one', () => {
    const forWeddings = [
      piece('kurta', { occasions: ['wedding'] }),
      piece('churidar', { occasions: ['reception'] }),
      piece('juttis', { occasions: ['college'] }),
    ];
    expect(part('occasion', outfit(...forWeddings), { occasionType: 'wedding' })).toBe(10);
    expect(part('occasion', outfit(...forWeddings), { occasionType: 'office' })).toBe(0);
  });
});

describe('similarity', () => {
  const matching = (...values: (number | null)[]) => {
    const [top = null, bottom = null, shoes = null] = values;
    return outfit(
      piece('shirt', { similarity: top }),
      piece('trousers', { similarity: bottom }),
      piece('loafers', { similarity: shoes }),
    );
  };

  it('spreads the values that really occur over all points', () => {
    expect(part('similarity', matching(0.1, 0.1, 0.1))).toBe(0);
    expect(part('similarity', matching(0.5, 0.5, 0.5))).toBe(15);
    expect(part('similarity', matching(0.4, 0.4, 0.4))).toBeGreaterThan(
      part('similarity', matching(0.3, 0.3, 0.3)),
    );
  });

  it('is neutral when nothing is known, and uses what is known otherwise', () => {
    expect(part('similarity', matching(null, null, null))).toBe(7.5);
    expect(part('similarity', matching(0.5, null, null))).toBe(15);
  });
});

describe('season', () => {
  const warm = (warmth: 1 | 2 | 3 | 4 | 5) => outfit(piece('shirt', { warmth }), trousers, loafers);

  it.each(['summer', 'monsoon'] as const)('wants light clothes in %s', (season) => {
    expect(part('season', warm(1), { season })).toBe(10);
    expect(part('season', warm(3), { season })).toBe(5);
  });

  it('wants warm clothes in winter, and a layer counts', () => {
    const winter = { season: 'winter' } as const;
    expect(part('season', warm(4), winter)).toBe(10);
    expect(part('season', warm(1), winter)).toBeLessThan(4);
    const layered = outfit(
      piece('tshirt', { warmth: 1 }),
      trousers,
      loafers,
      piece('jacket', { warmth: 4 }),
    );
    expect(part('season', layered, winter)).toBe(10);
    const inShorts = outfit(
      piece('sweater', { warmth: 4 }),
      piece('shorts', { warmth: 1 }),
      loafers,
    );
    expect(part('season', inShorts, winter)).toBeLessThan(7);
    expect(part('season', outfit(piece('saree', { warmth: 3 }), loafers), winter)).toBe(10);
  });

  it('does not judge the shoes, or anything when all seasons are fine', () => {
    const boots = outfit(piece('shirt', { warmth: 1 }), trousers, piece('boots', { warmth: 5 }));
    expect(part('season', boots, { season: 'summer' })).toBe(10);
    expect(part('season', warm(5), { season: 'all' })).toBe(10);
  });
});

describe('freshness', () => {
  const worn = (change: Partial<ScoreContext>) =>
    part('freshness', plain, {}, { ...noHistory, ...change });

  it('is full for clothes that were not worn lately', () => {
    expect(part('freshness', plain)).toBe(5);
    expect(worn({ wornRecently: new Set(['something else']) })).toBe(5);
  });

  it('is lower for each piece that was, and lower still after the same kind of occasion', () => {
    const shirtOnly = new Set(['shirt']);
    const one = worn({ wornRecently: shirtOnly });
    expect(one).toBeLessThan(5);
    expect(worn({ wornRecently: new Set(['shirt', 'trousers']) })).toBeLessThan(one);
    expect(worn({ wornRecently: shirtOnly, wornToSameOccasion: shirtOnly })).toBeLessThan(one);
    const everything = new Set(['shirt', 'trousers', 'loafers']);
    expect(worn({ wornRecently: everything, wornToSameOccasion: everything })).toBe(0);
  });
});

describe('ratings', () => {
  const rated = (rating: number): ScoreContext => ({
    ...noHistory,
    pairRatings: new Map([[pairKey('trousers', 'shirt'), rating]]),
  });

  it('is neutral without any, and follows what the user liked', () => {
    expect(part('feedback', plain)).toBe(2.5);
    expect(part('feedback', plain, {}, rated(1))).toBe(5);
    expect(part('feedback', plain, {}, rated(-1))).toBe(0);
    // About other clothes
    expect(part('feedback', outfit(piece('polo'), trousers, loafers), {}, rated(-1))).toBe(2.5);
  });

  it('finds a pair whichever item comes first', () => {
    expect(pairKey('a', 'b')).toBe(pairKey('b', 'a'));
  });
});
