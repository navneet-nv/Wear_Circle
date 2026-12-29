import {
  CATEGORIES,
  OCCASION_TYPES,
  SEASONS,
  SLOTS,
  type Category,
  type Formality,
  type ParsedOccasion,
} from '@wearcircle/shared';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiError } from '../../src/ai/ai-error.ts';
import type { LLMProvider } from '../../src/ai/provider.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { ItemModel } from '../../src/modules/items/item.model.ts';
import { isOneOf } from '../../src/modules/recommendations/color.ts';
import { createEngine } from '../../src/modules/recommendations/engine.ts';
import { isRuledOut } from '../../src/modules/recommendations/item-rules.ts';
import { mainItems, suits } from '../../src/modules/recommendations/outfit.ts';
import { fakeStylist, pickLast } from '../helpers/fake-stylist.ts';
import { NOW, occasion, wearing } from '../helpers/outfits.ts';
import { useTestDb } from '../helpers/test-db.ts';
import { seedWardrobe, type SeedItem } from '../helpers/test-items.ts';

useTestDb();

const lines: string[] = [];
const logger = createLogger(
  { NODE_ENV: 'test', LOG_LEVEL: 'trace' },
  { write: (line) => void lines.push(line) },
);
const noWishes = { avoidColors: [], stylePrefs: [] };
const input = { text: 'party at the house of Farhan' };
let me: string;

const engineWith = (ai: Pick<LLMProvider, 'generateJson' | 'embed'>) =>
  createEngine({ ai, logger, now: () => NOW });
const basics: SeedItem[] = [
  { name: 'Shirt', occasions: ['party'] },
  { name: 'Polo', category: 'polo', occasions: ['party'] },
  { name: 'Tee', category: 'tshirt', formality: 2 },
  { slot: 'bottom', name: 'Trousers' },
  { slot: 'bottom', category: 'jeans', name: 'Jeans' },
  { slot: 'footwear', name: 'Loafers' },
  { slot: 'footwear', category: 'sneakers', name: 'Sneakers' },
];

beforeEach(() => {
  me = new Types.ObjectId().toString();
  lines.length = 0;
});

describe('with a working AI', () => {
  it('answers with what the AI chose', async () => {
    await seedWardrobe(me, basics);
    const {
      occasion: understood,
      outfits,
      missingAdvice,
      engine,
    } = await engineWith(fakeStylist())(me, input, noWishes);
    expect(understood).toEqual(occasion());
    expect(outfits).toHaveLength(3);
    expect(outfits[0]?.title).toMatch(/^Choice c/);
    expect(missingAdvice).toBeNull();
    expect(engine).toMatchObject({
      mode: 'llm',
      occasionSource: 'llm',
      model: 'fake',
      promptVersion: 'outfit-rerank@1',
      tokensIn: 0,
    });
  });

  it('gives the embedding 3 seconds and compares it with the clothes', async () => {
    await seedWardrobe(me, basics);
    const ai = fakeStylist();
    const embed = vi.spyOn(ai, 'embed');
    await engineWith(ai)(me, input, noWishes);
    expect(embed.mock.calls).toEqual([[[occasion().summary], 'query', { timeoutMs: 3000 }]]);
  });

  it('never suggests a colour from the profile that the user avoids', async () => {
    const black = [{ name: 'black', hex: '#111111', share: 1 }];
    await seedWardrobe(me, [
      ...basics,
      { name: 'Black shirt', colors: black, occasions: ['party'] },
    ]);
    const wishes = { avoidColors: ['Black'], stylePrefs: [] };
    const { outfits, occasion: understood } = await engineWith(fakeStylist())(me, input, wishes);
    const names = outfits.flatMap(({ core }) => core.map(({ attributes }) => attributes.name));
    expect(names).not.toContain('Black shirt');
    // It is a wish of the user and not something they said about this occasion
    expect(understood.avoidColors).toEqual([]);
  });

  it('logs every step with its time, and nothing that the user typed', async () => {
    await seedWardrobe(me, basics);
    await engineWith(fakeStylist())(me, input, noWishes);
    const steps = lines.map((line) => (JSON.parse(line) as { step?: string }).step);
    expect(steps).toEqual(['parse', 'embed', 'retrieve', 'score', 'rerank', undefined]);
    expect(lines.every((line) => line.includes('latencyMs'))).toBe(true);
    expect(lines.join()).not.toMatch(/Farhan|Shirt/);
  });
});

describe('when the AI fails', () => {
  const down: Pick<LLMProvider, 'generateJson' | 'embed'> = {
    generateJson: () => Promise.reject(new AiError('timeout', 'too slow')),
    embed: () => Promise.reject(new AiError('unavailable', 'down')),
  };

  it('still finds good outfits without any help from it', async () => {
    await seedWardrobe(me, basics);
    const { outfits, occasion: understood, engine } = await engineWith(down)(me, input, noWishes);
    expect(understood.occasionType).toBe('party');
    expect(outfits).toHaveLength(3);
    expect(outfits[0]?.reason).toContain('dress code');
    expect(engine).toMatchObject({ mode: 'fallback', occasionSource: 'rules' });
    expect(engine).not.toHaveProperty('model');
  });

  it.each([
    [
      'picks an outfit that does not exist',
      () => ({
        picks: ['c1', 'c2', 'c12'].map((candidateId) => ({ candidateId, title: 'a', reason: 'b' })),
      }),
    ],
    ['answers nonsense', () => 'hello'],
    [
      'times out while choosing',
      () => {
        throw new AiError('timeout', 'too slow');
      },
    ],
    [
      'hits a mistake of ours',
      () => {
        throw new TypeError('a bug');
      },
    ],
  ])('uses the points when it %s', async (_label, choose) => {
    await seedWardrobe(me, basics);
    const good = await engineWith(down)(me, input, noWishes);
    const { outfits, engine } = await engineWith(fakeStylist({ choose }))(me, input, noWishes);
    expect(engine).toMatchObject({ mode: 'fallback', occasionSource: 'llm' });
    expect(outfits).toHaveLength(good.outfits.length);
    const totals = outfits.map(({ score }) => score.total);
    expect(totals).toEqual(totals.toSorted((a, b) => b - a));
  });

  it('logs a mistake of ours as an error', async () => {
    await seedWardrobe(me, basics);
    const choose = () => {
      throw new TypeError('a bug');
    };
    await engineWith(fakeStylist({ choose }))(me, input, noWishes);
    expect(lines.some((line) => line.includes('"level":50'))).toBe(true);
  });
});

describe('when the wardrobe has little to offer', () => {
  const wedding = occasion({ occasionType: 'wedding', formalityTarget: { min: 4, max: 5 } });

  it('says so instead of suggesting slippers for a wedding, and does not ask the AI', async () => {
    await seedWardrobe(me, [
      { name: 'Shirt', formality: 4 },
      { slot: 'bottom', name: 'Trousers', formality: 4 },
      { slot: 'footwear', category: 'slippers', name: 'Slippers', formality: 1 },
    ]);
    const choose = vi.fn(pickLast);
    const ai = fakeStylist({ parse: () => wedding, choose });
    const { outfits, missingAdvice, engine } = await engineWith(ai)(me, input, noWishes);
    expect(outfits).toEqual([]);
    expect(missingAdvice).toContain('festive shoes');
    expect(engine.mode).toBe('fallback');
    expect(choose).not.toHaveBeenCalled();
  });

  it('uses the closest shoes and says that better ones are missing', async () => {
    await seedWardrobe(me, [
      { slot: 'one_piece', category: 'saree', name: 'Saree', formality: 5 },
      { slot: 'footwear', category: 'sneakers', name: 'Sneakers', formality: 2 },
    ]);
    const ai = fakeStylist({ parse: () => wedding });
    const { outfits, missingAdvice } = await engineWith(ai)(me, input, noWishes);
    expect(outfits).toHaveLength(1);
    expect(missingAdvice).toContain('no festive shoes');
  });
});

describe('200 random wardrobes and occasions', () => {
  /** Random, but the same in every run. */
  function randomFrom(seed: number) {
    let state = seed;
    const next = () => {
      state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
      return state / 4_294_967_296;
    };
    const pick = <T>(values: readonly T[]): T => {
      const value = values[Math.floor(next() * values.length)];
      if (value === undefined) throw new Error('nothing to pick from');
      return value;
    };
    return { next, pick, upTo: (max: number) => Math.floor(next() * (max + 1)) };
  }
  type Random = ReturnType<typeof randomFrom>;

  const COLORS = [
    { name: 'black', hex: '#111111' },
    { name: 'white', hex: '#ffffff' },
    { name: 'red', hex: '#cf2230' },
    { name: 'yellow', hex: '#f3c11b' },
    { name: 'blue', hex: '#2f6fd0' },
  ];
  const LEVELS: Formality[] = [1, 2, 3, 4, 5];

  const randomItem = ({ pick }: Random): SeedItem => {
    const slot = pick(SLOTS);
    return {
      slot,
      category: pick<Category>(CATEGORIES[slot]),
      formality: pick(LEVELS),
      warmth: pick(LEVELS),
      colors: [{ ...pick(COLORS), share: 1 }],
      occasions: [pick(OCCASION_TYPES)],
    };
  };
  const randomOccasion = ({ pick, next }: Random): ParsedOccasion => {
    const min = pick(LEVELS);
    return occasion({
      occasionType: pick(OCCASION_TYPES),
      formalityTarget: { min, max: pick(LEVELS.filter((level) => level >= min)) },
      season: pick(SEASONS),
      avoidColors: next() < 0.3 ? [pick(COLORS).name] : [],
    });
  };

  it('never break a promise', async () => {
    let answers = 0;
    let shown = 0;
    for (let wardrobe = 0; wardrobe < 20; wardrobe++) {
      const random = randomFrom(wardrobe + 1);
      const owner = new Types.ObjectId().toString();
      const mine = Array.from({ length: 6 + random.upTo(24) }, () => randomItem(random));
      const ids = new Set(await seedWardrobe(owner, mine));
      // Clothes that must never show up
      await seedWardrobe(new Types.ObjectId().toString(), mine);
      await seedWardrobe(owner, [
        { ...randomItem(random), status: 'archived' },
        { ...randomItem(random), deletedAt: new Date() },
      ]);

      for (let round = 0; round < 10; round++) {
        const wanted = randomOccasion(random);
        const avoided = random.pick(COLORS).name;
        // One AI in five talks nonsense
        const choose = random.next() < 0.2 ? () => 'nonsense' : pickLast;
        const ai = fakeStylist({ parse: () => wanted, choose });
        const wishes = { avoidColors: [avoided], stylePrefs: [] };
        const { outfits, missingAdvice } = await engineWith(ai)(owner, input, wishes);

        answers += 1;
        shown += outfits.length;
        expect(outfits.length).toBeLessThanOrEqual(3);
        if (outfits.length < 3) expect(missingAdvice).not.toBeNull();
        expect(
          new Set(outfits.map((outfit) => wearing({ ...outfit, accessories: [] }).join())).size,
        ).toBe(outfits.length);
        for (const outfit of outfits) {
          const pieces = [...mainItems(outfit), ...outfit.accessories];
          expect(pieces.every(({ id }) => ids.has(id))).toBe(true);
          const slots = outfit.core
            .map(({ attributes }) => attributes.slot)
            .toSorted()
            .join();
          expect(['bottom,footwear,top', 'footwear,one_piece']).toContain(slots);
          for (const { attributes } of pieces) {
            expect(isRuledOut(attributes, wanted)).toBe(false);
            expect(attributes.colors.slice(0, 1).some((main) => isOneOf(main, [avoided]))).toBe(
              false,
            );
          }
          const [garment, ...others] = outfit.core;
          for (const { attributes } of others) {
            const goes =
              garment !== undefined &&
              suits(attributes.category, garment.attributes.category, wanted.occasionType);
            expect(goes).toBe(true);
          }
          expect(outfit.accessories.length).toBeLessThanOrEqual(2);
          expect(outfit.score.total).toBeGreaterThan(0);
        }
      }
      await ItemModel.deleteMany({});
    }
    expect(answers).toBe(200);
    // Proof that the checks above had something to check
    expect(shown).toBeGreaterThan(200);
  }, 60_000);
});
