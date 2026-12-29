import type { Category, ParsedOccasion } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import {
  addAccessories,
  assembleOutfits,
  MAX_OUTFITS,
} from '../../src/modules/recommendations/assembler.ts';
import {
  pickDiverse,
  rankOutfits,
  type ScoredOutfit,
} from '../../src/modules/recommendations/outfit-ranking.ts';
import { scoreOutfit } from '../../src/modules/recommendations/scorer.ts';
import { noHistory, occasion, outfit, piece, wardrobe, wearing } from '../helpers/outfits.ts';

const many = (count: number, category: Category) =>
  Array.from({ length: count }, (_, index) => piece(category, { id: `${category} ${index}` }));
const rank = (items: ReturnType<typeof wardrobe>, change: Partial<ParsedOccasion> = {}) =>
  rankOutfits(items, occasion(change), noHistory);

describe('assembleOutfits', () => {
  it('makes every combination of both kinds', () => {
    const { items } = wardrobe(
      ...many(2, 'shirt'),
      ...many(3, 'trousers'),
      ...many(2, 'saree'),
      ...many(2, 'loafers'),
    );
    const outfits = assembleOutfits(items);
    expect(outfits.filter(({ template }) => template === 'separates')).toHaveLength(12);
    expect(outfits.filter(({ template }) => template === 'one_piece')).toHaveLength(4);
    expect(new Set(outfits.map((look) => wearing(look).join())).size).toBe(16);
  });

  it('stops at 500 and keeps the ones from the top of the lists', () => {
    const { items } = wardrobe(
      ...many(20, 'shirt'),
      ...many(20, 'trousers'),
      ...many(5, 'loafers'),
    );
    const outfits = assembleOutfits(items).map(wearing);
    expect(outfits).toHaveLength(MAX_OUTFITS);
    expect(outfits[0]).toEqual(['shirt 0', 'trousers 0', 'loafers 0']);
    expect(outfits).not.toContainEqual(['shirt 19', 'trousers 19', 'loafers 4']);
  });

  it('makes nothing without shoes', () => {
    expect(assembleOutfits(wardrobe(...many(2, 'shirt'), ...many(2, 'jeans')).items)).toEqual([]);
  });
});

describe('layers', () => {
  const tee = piece('tshirt', { warmth: 1 });
  const basics = [tee, piece('jeans'), piece('sneakers')];
  const jacket = piece('jacket', { warmth: 4 });
  const layerFor = (items: ReturnType<typeof wardrobe>, change: Partial<ParsedOccasion>) =>
    rank(items, change)[0]?.layer?.id ?? null;

  it('are added in winter, when the clothes are not warm already', () => {
    expect(layerFor(wardrobe(...basics, jacket), { season: 'winter' })).toBe('jacket');
    expect(layerFor(wardrobe(...basics, jacket), { season: 'summer' })).toBeNull();
  });

  it('do not go over a warm sweater only because they score well', () => {
    const casual = [
      piece('jeans', { formality: 2, occasions: [] }),
      piece('sneakers', { formality: 2, occasions: [] }),
    ];
    // Dressier than the rest, made for the occasion, and the only colour
    const tempting = piece('jacket', { formality: 4, color: 'red', warmth: 4 });
    const winter = { season: 'winter' } as const;
    const sweater = piece('sweater', { formality: 2, warmth: 4 });
    expect(layerFor(wardrobe(sweater, ...casual, tempting), winter)).toBeNull();
    const thin = piece('tshirt', { formality: 2, warmth: 1 });
    expect(layerFor(wardrobe(thin, ...casual, tempting), winter)).toBe('jacket');
  });

  it('are not worn at home', () => {
    const change = { season: 'winter', occasionType: 'home' } as const;
    expect(layerFor(wardrobe(...basics, jacket), change)).toBeNull();
  });

  it('are added for a formal occasion when they make it more formal', () => {
    const interview: Partial<ParsedOccasion> = {
      occasionType: 'interview',
      formalityTarget: { min: 4, max: 5 },
    };
    const formal = [
      piece('shirt', { formality: 4 }),
      piece('trousers', { formality: 3 }),
      piece('formal_shoes', { formality: 4 }),
    ];
    const blazer = piece('blazer', { formality: 5, occasions: ['office'] });
    expect(layerFor(wardrobe(...formal, blazer), interview)).toBe('blazer');
    const hoodie = piece('jacket', { formality: 2, occasions: ['college'] });
    expect(layerFor(wardrobe(...formal, hoodie), interview)).toBeNull();
  });

  it('suit the clothes: no blazer or puffer over a kurta set', () => {
    const kurta = [piece('kurta_pajama_set', { warmth: 1 }), piece('mojaris')];
    const winter = { season: 'winter' } as const;
    const western = [piece('blazer', { warmth: 3 }), jacket, piece('denim_jacket', { warmth: 3 })];
    expect(layerFor(wardrobe(...kurta, ...western), winter)).toBeNull();
    const withShawl = wardrobe(...kurta, ...western, piece('shawl', { warmth: 3 }));
    expect(layerFor(withShawl, winter)).toBe('shawl');
  });
});

describe('accessories', () => {
  const withAccessories = (
    look: Parameters<typeof addAccessories>[0],
    accessories: Parameters<typeof addAccessories>[1],
    change: Partial<ParsedOccasion> = {},
  ) => addAccessories(look, accessories, occasion(change)).accessories.map(({ id }) => id);
  const western = outfit(piece('shirt'), piece('trousers'), piece('loafers'));
  const traditional = outfit(piece('kurta'), piece('churidar'), piece('juttis'));

  it('have to be made for the occasion', () => {
    const cap = piece('cap', { occasions: ['college'] });
    expect(withAccessories(western, [cap, piece('watch')])).toEqual(['watch']);
    expect(withAccessories(western, [cap])).toEqual([]);
  });

  it('are at most two, of different kinds', () => {
    const chosen = withAccessories(western, [
      piece('watch', { id: 'watch 1' }),
      piece('watch', { id: 'watch 2' }),
      piece('belt'),
      piece('bag'),
    ]);
    expect(chosen).toEqual(['watch 1', 'belt']);
  });

  it.each<[Category, string, typeof western, boolean]>([
    ['tie', 'a shirt', western, true],
    ['tie', 'a T-shirt', outfit(piece('tshirt'), piece('jeans'), piece('loafers')), false],
    ['tie', 'a kurta', traditional, false],
    ['belt', 'a saree', outfit(piece('saree'), piece('heels')), false],
    ['dupatta', 'a kurta', traditional, true],
    ['dupatta', 'a shirt', western, false],
    ['turban_safa', 'a shirt', western, false],
    ['cap', 'a kurta', traditional, false],
    ['pocket_square', 'a shirt alone', western, false],
    ['pocket_square', 'a blazer', { ...western, layer: piece('blazer') }, true],
  ])('%s with %s: %s', (category, _label, look, expected) => {
    expect(withAccessories(look, [piece(category)])).toEqual(expected ? [category] : []);
  });

  it('are no caps where people dress up', () => {
    const cap = [piece('cap')];
    expect(withAccessories(western, cap, { formalityTarget: { min: 2, max: 3 } })).toEqual(['cap']);
    expect(withAccessories(western, cap, { formalityTarget: { min: 3, max: 4 } })).toEqual([]);
    const dress = outfit(piece('dress'), piece('sneakers'));
    expect(withAccessories(dress, cap, { formalityTarget: { min: 2, max: 3 } })).toEqual([]);
  });

  it('are not warm in summer', () => {
    const scarf = piece('scarf', { warmth: 4 });
    expect(withAccessories(western, [scarf], { season: 'summer' })).toEqual([]);
    expect(withAccessories(western, [scarf], { season: 'winter' })).toEqual(['scarf']);
  });

  it('match the colours of the clothes', () => {
    const red = outfit(piece('dress', { color: 'red' }), piece('heels', { color: 'black' }));
    const bags = [piece('bag', { id: 'orange', color: 'orange' }), piece('bag', { id: 'black' })];
    expect(withAccessories(red, bags)).toEqual(['black']);
  });

  it('do not change the score of an outfit', () => {
    const clothes = [piece('shirt'), piece('trousers'), piece('loafers')];
    const [bare] = rank(wardrobe(...clothes));
    const [complete] = rank(wardrobe(...clothes, piece('watch')));
    expect(complete?.accessories).toHaveLength(1);
    expect(complete?.score).toEqual(bare?.score);
  });
});

describe('pickDiverse', () => {
  /** An outfit with this score, from a top, a bottom and shoes named by letters. */
  const scored = (total: number, top: string, bottom: string, shoes: string): ScoredOutfit => {
    const look = outfit(
      piece('shirt', { id: top }),
      piece('trousers', { id: bottom }),
      piece('loafers', { id: shoes }),
    );
    const { breakdown } = scoreOutfit(look, occasion(), noHistory);
    return { ...look, score: { total, breakdown } };
  };
  const totals = (outfits: ScoredOutfit[]) => outfits.map(({ score }) => score.total);

  it('skips outfits that share two items when there are enough others', () => {
    const picked = pickDiverse([
      scored(90, 'a', 'x', '1'),
      scored(89, 'b', 'x', '1'),
      scored(88, 'b', 'y', '1'),
      scored(87, 'c', 'z', '1'),
    ]);
    expect(totals(picked)).toEqual([90, 88, 87]);
  });

  it('prefers a good outfit that shares two over an odd one', () => {
    const picked = pickDiverse([
      scored(86, 'sweater', 'jeans', 'sneakers'),
      scored(82, 'tee', 'jeans', 'sneakers'),
      // These two differ from the first one and from each other, but nobody would wear them
      scored(75, 'tee', 'jeans', 'mojaris'),
      scored(74, 'tee', 'shorts', 'sneakers'),
    ]);
    expect(totals(picked)).toEqual([86, 82, 75]);
  });

  it('does not show the same dress again while there is anything else', () => {
    const { breakdown } = scoreOutfit(
      outfit(piece('dress'), piece('heels')),
      occasion(),
      noHistory,
    );
    const dress = (total: number, id: string, shoes: string): ScoredOutfit => ({
      ...outfit(piece('dress', { id }), piece('heels', { id: shoes })),
      score: { total, breakdown },
    });
    const same = [dress(90, 'red', '1'), dress(89, 'red', '2'), dress(88, 'red', '3')];
    expect(totals(pickDiverse([...same, dress(70, 'blue', '1')]))).toEqual([90, 89, 70]);
    const others = [dress(60, 'blue', '1'), scored(50, 'a', 'x', '1')];
    expect(totals(pickDiverse([...same, ...others]))).toEqual([90, 60, 50]);
    // With nothing else, other shoes are better than an empty place
    expect(totals(pickDiverse(same))).toEqual([90, 89, 88]);
  });

  it('returns at most 12, and what there is when there is less', () => {
    const different = Array.from({ length: 20 }, (_, index) =>
      scored(90 - index / 10, `t${index}`, `b${index}`, `s${index}`),
    );
    expect(pickDiverse(different)).toHaveLength(12);
    expect(pickDiverse(different, 2)).toHaveLength(2);
    expect(pickDiverse(different.slice(0, 1))).toHaveLength(1);
    expect(pickDiverse([])).toEqual([]);
  });
});

describe('rankOutfits', () => {
  it('puts the best first and explains every score', () => {
    const outfits = rank(
      wardrobe(
        ...many(8, 'shirt'),
        ...many(6, 'trousers'),
        ...many(5, 'loafers'),
        piece('tshirt', { formality: 2, occasions: [] }),
      ),
    );
    expect(outfits).toHaveLength(12);
    const totals = outfits.map(({ score }) => score.total);
    expect(totals).toEqual(totals.toSorted((a, b) => b - a));
    expect(outfits[0]?.score.breakdown).toMatchObject({ occasion: 15 });
  });

  it('never returns an outfit that is not allowed', () => {
    const wedding = { occasionType: 'wedding', formalityTarget: { min: 4, max: 5 } } as const;
    expect(rank(wardrobe(piece('shirt'), piece('shorts'), piece('loafers')), wedding)).toEqual([]);
  });

  it('keeps mojaris for traditional clothes, and lets juttis go with jeans', () => {
    const shoes = [piece('mojaris'), piece('juttis')];
    const withJeans = rank(wardrobe(piece('shirt'), piece('jeans'), ...shoes)).map(wearing);
    expect(withJeans).toEqual([['shirt', 'jeans', 'juttis']]);
    const withKurta = rank(wardrobe(piece('kurta'), piece('jeans'), ...shoes));
    expect(withKurta).toHaveLength(2);
  });

  it('scores 500 outfits in less than 50 ms', () => {
    const { items } = wardrobe(
      ...many(10, 'shirt'),
      ...many(10, 'trousers'),
      ...many(5, 'loafers'),
    );
    const outfits = assembleOutfits(items);
    expect(outfits).toHaveLength(500);
    const runs = 10;
    // Processor time of this thread, not the clock: other programs on the computer do not count
    const before = process.threadCpuUsage();
    for (let run = 0; run < runs; run++) {
      for (const look of outfits) scoreOutfit(look, occasion(), noHistory);
    }
    const { user, system } = process.threadCpuUsage(before);
    expect((user + system) / 1000 / runs).toBeLessThan(50);
  });
});
