import { SLOTS, type ParsedOccasion, type Slot } from '@wearcircle/shared';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger } from '../../src/lib/logger.ts';
import {
  meaningSearchPipeline,
  type searchByMeaning,
} from '../../src/modules/items/item-candidates.repo.ts';
import {
  cosineSimilarity,
  createCandidateFinder,
  type Candidates,
} from '../../src/modules/recommendations/retrieval.ts';
import { useTestDb } from '../helpers/test-db.ts';
import { seedWardrobe, type SeedItem } from '../helpers/test-items.ts';

useTestDb();

const me = new Types.ObjectId().toString();
const someoneElse = new Types.ObjectId().toString();
const OCCASION = [1, 0];

const lines: string[] = [];
const logger = createLogger(
  { NODE_ENV: 'test', LOG_LEVEL: 'trace' },
  { write: (line) => void lines.push(line) },
);
const search = vi.fn<typeof searchByMeaning>();
const getCandidates = createCandidateFinder({ logger, search });

const office: ParsedOccasion = {
  occasionType: 'office',
  formalityTarget: { min: 3, max: 4 },
  setting: 'indoor',
  timeOfDay: 'morning',
  season: 'all',
  audience: 'colleagues',
  preferColors: [],
  avoidColors: [],
  comfortPriority: 'medium',
  summary: 'A day at the office.',
};
const wedding: ParsedOccasion = {
  ...office,
  occasionType: 'wedding',
  formalityTarget: { min: 5, max: 5 },
};

const names = ({ items }: Candidates, slot: Slot) =>
  items[slot].map(({ attributes }) => attributes.name);
/** A unit vector whose cosine with the occasion is this number. */
const near = (cosine: number) => [cosine, Math.sqrt(1 - cosine * cosine)];
const basics: SeedItem[] = [
  { slot: 'top', name: 'Shirt', formality: 4 },
  { slot: 'bottom', name: 'Trousers', formality: 4 },
  { slot: 'footwear', name: 'Loafers', formality: 4 },
];

beforeEach(() => {
  search.mockReset();
  lines.length = 0;
});

describe('whose clothes and which', () => {
  it('never returns the clothes of someone else', async () => {
    await seedWardrobe(someoneElse, basics);
    const [mine] = await seedWardrobe(me, [{ name: 'Mine' }]);
    const { items, coverage } = await getCandidates(me, office, OCCASION);
    expect(Object.values(items).flatMap((slot) => slot.map(({ id }) => id))).toEqual([mine]);
    expect(coverage.footwear).toBe('missing');
  });

  it('leaves out clothes that cannot be worn now', async () => {
    await seedWardrobe(me, [
      { name: 'Ready' },
      { name: 'Archived', status: 'archived' },
      { name: 'Being analysed', status: 'processing' },
      { name: 'Failed', status: 'failed' },
      { name: 'Deleted', deletedAt: new Date() },
    ]);
    expect(names(await getCandidates(me, office, OCCASION), 'top')).toEqual(['Ready']);
  });

  it('returns what the scorer needs, without the embedding', async () => {
    const lastWornAt = new Date('2026-12-01T00:00:00Z');
    const stats = { wearCount: 2, lastWornAt };
    const [id] = await seedWardrobe(me, [{ embedding: near(0.6), stats }]);
    const { items } = await getCandidates(me, office, OCCASION);
    const [candidate] = items.top;
    expect(candidate).toMatchObject({ id, stats, attributes: { slot: 'top', formality: 3 } });
    expect(candidate?.similarity).toBeCloseTo(0.6);
    expect(candidate).not.toHaveProperty('embedding');
  });
});

describe('dress level', () => {
  const levels = ([1, 2, 3, 4, 5] as const).map((formality) => ({
    name: `Level ${formality}`,
    formality,
  }));

  it('allows one level above and below the target', async () => {
    await seedWardrobe(me, levels);
    const inOffice = names(await getCandidates(me, office, null), 'top');
    expect(inOffice.toSorted()).toEqual(['Level 2', 'Level 3', 'Level 4', 'Level 5']);
  });

  it('does not apply to accessories', async () => {
    await seedWardrobe(me, [{ slot: 'accessory', name: 'Cap', formality: 1 }]);
    const candidates = await getCandidates(me, wedding, OCCASION);
    expect(names(candidates, 'accessory')).toEqual(['Cap']);
    expect(candidates.coverage.accessory).toBe('suitable');
  });
});

describe('when something is missing', () => {
  it('tells what fits, what does not and what the user does not own', async () => {
    await seedWardrobe(me, [
      ...basics,
      { slot: 'outerwear', name: 'Old hoodie jacket', formality: 1 },
    ]);
    const { items, coverage } = await getCandidates(me, wedding, OCCASION);
    expect(coverage).toEqual({
      top: 'suitable',
      bottom: 'suitable',
      footwear: 'suitable',
      outerwear: 'unsuitable',
      one_piece: 'missing',
      accessory: 'missing',
    });
    expect(items.outerwear).toEqual([]);
  });

  it('offers the closest shoes when no pair fits', async () => {
    await seedWardrobe(me, [
      ...basics.slice(0, 2),
      { slot: 'footwear', name: 'Slippers', formality: 1 },
      { slot: 'footwear', name: 'Sneakers', formality: 2 },
      { slot: 'footwear', name: 'Canvas shoes', formality: 2 },
      { slot: 'one_piece', name: 'Beach dress', formality: 1 },
    ]);
    const candidates = await getCandidates(me, wedding, OCCASION);
    expect(names(candidates, 'footwear').toSorted()).toEqual(['Canvas shoes', 'Sneakers']);
    expect(candidates.coverage.footwear).toBe('closest');
    // With these shoes an outfit is possible, so nothing else has to give way
    expect(candidates.coverage).toMatchObject({ top: 'suitable', one_piece: 'unsuitable' });
  });

  it('offers other shoes when the only fitting ones need traditional clothes', async () => {
    await seedWardrobe(me, [
      ...basics.slice(0, 2),
      { slot: 'footwear', category: 'mojaris', name: 'Mojaris', formality: 5 },
      { slot: 'footwear', category: 'sneakers', name: 'Sneakers', formality: 2 },
    ]);
    const candidates = await getCandidates(me, wedding, OCCASION);
    expect(names(candidates, 'footwear').toSorted()).toEqual(['Mojaris', 'Sneakers']);
    expect(candidates.coverage.footwear).toBe('closest');

    await seedWardrobe(me, [{ slot: 'top', category: 'kurta', name: 'Kurta', formality: 5 }]);
    const withKurta = await getCandidates(me, wedding, OCCASION);
    expect(names(withKurta, 'footwear')).toEqual(['Mojaris']);
    expect(withKurta.coverage.footwear).toBe('suitable');
  });

  it('offers other bottoms when the only fitting ones need a kurta', async () => {
    await seedWardrobe(me, [
      { slot: 'top', name: 'Shirt', formality: 5 },
      { slot: 'bottom', category: 'churidar', name: 'Churidar', formality: 5 },
      { slot: 'bottom', category: 'jeans', name: 'Jeans', formality: 2 },
      { slot: 'footwear', name: 'Loafers', formality: 5 },
    ]);
    const candidates = await getCandidates(me, wedding, OCCASION);
    expect(names(candidates, 'bottom').toSorted()).toEqual(['Churidar', 'Jeans']);
    expect(candidates.coverage.bottom).toBe('closest');
  });

  it('keeps casual clothes out when a one-piece already makes an outfit', async () => {
    await seedWardrobe(me, [
      { slot: 'one_piece', name: 'Silk saree', category: 'saree', formality: 5 },
      { slot: 'footwear', name: 'Heels', formality: 5 },
      { slot: 'top', name: 'Tee', formality: 2 },
      { slot: 'bottom', name: 'Jeans', formality: 2 },
    ]);
    const { items, coverage } = await getCandidates(me, wedding, OCCASION);
    expect(coverage).toMatchObject({ one_piece: 'suitable', top: 'unsuitable' });
    expect([...items.top, ...items.bottom]).toEqual([]);
  });

  it('still finds an outfit in a wardrobe that is casual only', async () => {
    await seedWardrobe(
      me,
      basics.map((item) => ({ ...item, formality: 2 })),
    );
    const { items, coverage } = await getCandidates(me, wedding, OCCASION);
    for (const slot of ['top', 'bottom', 'footwear'] as const) {
      expect(coverage[slot]).toBe('closest');
      expect(items[slot]).toHaveLength(1);
    }
  });

  it('has an answer for an empty wardrobe', async () => {
    const { items, coverage } = await getCandidates(me, office, OCCASION);
    for (const slot of SLOTS) {
      expect(items[slot]).toEqual([]);
      expect(coverage[slot]).toBe('missing');
    }
  });
});

describe('colours the user does not want', () => {
  const black = [{ name: 'jet black', hex: '#111111', share: 1 }];

  it('are left out before the best are picked', async () => {
    await seedWardrobe(me, [
      ...Array.from({ length: 10 }, () => ({ name: 'Black', colors: black, embedding: near(0.9) })),
      { name: 'White', embedding: near(0.1) },
    ]);
    const occasion = { ...office, avoidColors: ['black'] };
    expect(names(await getCandidates(me, occasion, OCCASION), 'top')).toEqual(['White']);
  });

  it('are not brought back as the closest choice', async () => {
    await seedWardrobe(me, [
      ...basics.slice(0, 2),
      { slot: 'footwear', name: 'Black shoes', formality: 4, colors: black },
    ]);
    const occasion = { ...office, avoidColors: ['black'] };
    const { items, coverage } = await getCandidates(me, occasion, OCCASION);
    expect(items.footwear).toEqual([]);
    expect(coverage.footwear).toBe('unsuitable');
  });
});

it('leaves out what is never allowed, even when there is nothing else', async () => {
  await seedWardrobe(me, [
    ...basics.slice(0, 2),
    { slot: 'footwear', category: 'slippers', name: 'Slippers', formality: 3 },
  ]);
  const occasion = { ...wedding, formalityTarget: { min: 4, max: 5 } as const };
  const { items, coverage } = await getCandidates(me, occasion, OCCASION);
  expect(items.footwear).toEqual([]);
  expect(coverage.footwear).toBe('unsuitable');
});

describe('the order', () => {
  it('puts the best match first and keeps only the best few of each slot', async () => {
    const twelve = Array.from({ length: 12 }, (_, index) => index);
    await seedWardrobe(
      me,
      SLOTS.flatMap((slot) =>
        twelve.map((index) => ({ slot, name: `Match ${index}`, embedding: near(index / 12) })),
      ),
    );
    const candidates = await getCandidates(me, office, OCCASION);
    expect(names(candidates, 'footwear')).toEqual([
      'Match 11',
      'Match 10',
      'Match 9',
      'Match 8',
      'Match 7',
    ]);
    const counts = SLOTS.map((slot) => [slot, candidates.items[slot].length]);
    expect(Object.fromEntries(counts)).toEqual({
      top: 8,
      bottom: 6,
      one_piece: 6,
      footwear: 5,
      outerwear: 4,
      accessory: 6,
    });
    expect(search).not.toHaveBeenCalled();
  });

  it('goes by tags and dress level when the AI is down', async () => {
    await seedWardrobe(me, [
      { name: 'Too casual', formality: 2, embedding: near(0.9) },
      { name: 'Right level', formality: 3 },
      { name: 'Tagged, casual', formality: 2, occasions: ['office'] },
      { name: 'Tagged, right level', formality: 4, occasions: ['office'] },
    ]);
    const candidates = await getCandidates(me, office, null);
    expect(names(candidates, 'top')).toEqual([
      'Tagged, right level',
      'Tagged, casual',
      'Right level',
      'Too casual',
    ]);
    expect(candidates.items.top.every(({ similarity }) => similarity === null)).toBe(true);
  });

  it('puts items it cannot compare last instead of failing', async () => {
    await seedWardrobe(me, [
      { name: 'No embedding' },
      { name: 'Other model', embedding: [1, 0, 0] },
      { name: 'Opposite', embedding: near(-0.9) },
    ]);
    const candidates = await getCandidates(me, office, OCCASION);
    expect(names(candidates, 'top')[0]).toBe('Opposite');
    expect(candidates.items.top.map(({ similarity }) => similarity).slice(1)).toEqual([null, null]);
  });
});

describe('a slot with more than 50 matching items', () => {
  const many = Array.from({ length: 51 }, (_, index) => ({
    name: `Top ${index}`,
    formality: index % 2 === 0 ? (3 as const) : (4 as const),
    embedding: near(index / 51),
  }));

  it('is searched by Atlas, within the right dress levels', async () => {
    const ids = await seedWardrobe(me, [
      ...many,
      { name: 'Pyjama top', formality: 1 },
      { slot: 'footwear', name: 'Loafers', embedding: near(0.5) },
    ]);
    const best = [...ids.slice(7, 8), ...ids.slice(3, 4)];
    search.mockResolvedValueOnce(best.map((id, index) => ({ id, similarity: 0.8 - index / 10 })));
    const candidates = await getCandidates(me, office, OCCASION);
    expect(search.mock.calls).toEqual([
      [me, { slot: 'top', formalities: [3, 4], embedding: OCCASION, limit: 50 }],
    ]);
    expect(names(candidates, 'top').slice(0, 2)).toEqual(['Top 7', 'Top 3']);
    expect(candidates.items.top).toHaveLength(8);
    // The small slot is still compared here
    expect(candidates.items.footwear[0]?.similarity).toBeCloseTo(0.5);
  });

  it('ignores anything the search returns that is not in the wardrobe', async () => {
    await seedWardrobe(me, many);
    const foreign = await seedWardrobe(someoneElse, [{ name: 'Not mine' }]);
    search.mockResolvedValueOnce(foreign.map((id) => ({ id, similarity: 1 })));
    const { items } = await getCandidates(me, office, OCCASION);
    expect(items.top.map(({ id }) => id)).not.toEqual(expect.arrayContaining(foreign));
    expect(items.top).toHaveLength(8);
  });

  it.each([
    ['fails', () => Promise.reject(new Error('SearchNotEnabled'))],
    ['finds nothing, as without an index', () => Promise.resolve([])],
  ])('is compared here when the search %s', async (_label, answer) => {
    await seedWardrobe(me, many);
    search.mockImplementationOnce(answer);
    const candidates = await getCandidates(me, office, OCCASION);
    expect(names(candidates, 'top').slice(0, 3)).toEqual(['Top 50', 'Top 49', 'Top 48']);
    expect(lines.join()).toContain('vector search');
  });

  it('works with the real search on a database that has none', async () => {
    await seedWardrobe(me, many);
    const candidates = await createCandidateFinder({ logger })(me, office, OCCASION);
    expect(names(candidates, 'top')[0]).toBe('Top 50');
  });
});

describe('meaningSearchPipeline', () => {
  it('filters by owner, state, slot and dress level inside the search', () => {
    const [stage, project] = meaningSearchPipeline(me, {
      slot: 'top',
      formalities: [3, 4],
      embedding: OCCASION,
      limit: 50,
    });
    expect(stage.$vectorSearch).toEqual({
      index: 'items_embedding',
      path: 'embedding',
      queryVector: OCCASION,
      exact: true,
      limit: 50,
      filter: {
        $and: [
          { userId: new Types.ObjectId(me) },
          { status: 'ready' },
          { 'attributes.slot': 'top' },
          { 'attributes.formality': { $in: [3, 4] } },
          { deletedAt: { $exists: false } },
        ],
      },
    });
    expect(project).toEqual({ $project: { score: { $meta: 'vectorSearchScore' } } });
  });
});

describe('cosineSimilarity', () => {
  it.each([
    [[1, 0], [2, 0], 1],
    [[1, 0], [0, 3], 0],
    [[1, 0], [-1, 0], -1],
    [[1, 0], [1, 0, 0], null],
    [[0, 0], [1, 0], null],
    [[], [], null],
  ])('of %j and %j is %s', (a, b, expected) => {
    expect(cosineSimilarity(a, b)).toBe(expected);
  });
});
