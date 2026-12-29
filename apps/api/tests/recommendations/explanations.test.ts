import { OUTFIT_REASON_MAX, OUTFIT_TITLE_MAX, SLOTS, type Slot } from '@wearcircle/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Coverage } from '../../src/modules/recommendations/candidate-pools.ts';
import { explainWithoutAi } from '../../src/modules/recommendations/fallback.ts';
import { missingAdvice } from '../../src/modules/recommendations/missing-advice.ts';
import { rankOutfits } from '../../src/modules/recommendations/outfit-ranking.ts';
import { rerank } from '../../src/modules/recommendations/reranker.ts';
import { fakeStylist, pickLast, type RerankQuestion } from '../helpers/fake-stylist.ts';
import { noHistory, occasion, piece, wardrobe, wearing } from '../helpers/outfits.ts';

const party = occasion();
const finalists = rankOutfits(
  wardrobe(
    piece('shirt', { id: 'white shirt' }),
    piece('polo', { id: 'red polo', color: 'red' }),
    piece('tshirt', { id: 'tee', formality: 2 }),
    piece('jeans', { id: 'jeans', color: 'navy' }),
    piece('chinos', { id: 'chinos' }),
    piece('sneakers'),
    piece('loafers', { color: 'black' }),
  ),
  party,
  noHistory,
);
const options = { userId: 'user-1', occasion: party, finalists, stylePrefs: ['minimal'] };

describe('rerank', () => {
  it('returns the outfits that the AI picked, with its words', async () => {
    const { data, model } = await rerank(fakeStylist(), options);
    expect(model).toBe('fake');
    expect(data.map(wearing)).toEqual(finalists.slice(-3).map(wearing));
    expect(data[0]).toMatchObject({ title: `Choice c${finalists.length - 2}` });
  });

  it('shows the AI everything it needs and no IDs of items or people', async () => {
    const choose = vi.fn(pickLast);
    const ai = fakeStylist({ choose });
    const generateJson = vi.spyOn(ai, 'generateJson');
    await rerank(ai, options);
    const [question] = choose.mock.calls[0] ?? [];
    expect(question).toMatchObject({ pick: 3, likes: ['minimal'] });
    expect(question?.outfits).toHaveLength(finalists.length);
    expect(question?.outfits[0]?.items[0]).toEqual({
      name: expect.any(String) as string,
      kind: expect.any(String) as string,
      colors: [expect.any(String)],
      pattern: 'solid',
      formality: 3,
      warmth: 2,
    });
    expect(generateJson.mock.calls[0]?.[0]).toMatchObject({ timeoutMs: 8000, endUser: 'user-1' });
    expect(generateJson.mock.calls[0]?.[0].user).not.toContain('user-1');
  });

  it('asks for fewer when there are fewer', async () => {
    const two = { ...options, finalists: finalists.slice(0, 2) };
    expect((await rerank(fakeStylist(), two)).data).toHaveLength(2);
  });

  const words = { title: 'Nice', reason: 'It suits you.' };
  const picks = (...ids: string[]) => ({
    picks: ids.map((candidateId) => ({ candidateId, ...words })),
  });
  it.each<[string, (question: RerankQuestion) => unknown]>([
    ['an outfit it was not offered', () => picks('c1', 'c2', 'c12')],
    ['an id that cannot exist', () => picks('c1', 'c2', '665f1f77bcf86cd799439011')],
    ['the same outfit twice', () => picks('c1', 'c1', 'c2')],
    ['too few', () => picks('c1', 'c2')],
    ['too many', () => picks('c1', 'c2', 'c3', 'c4')],
    [
      'a title that is too long',
      () => ({
        picks: ['c1', 'c2', 'c3'].map((candidateId) => ({
          candidateId,
          title: 'x'.repeat(OUTFIT_TITLE_MAX + 1),
          reason: 'ok',
        })),
      }),
    ],
    ['an extra field', () => ({ ...picks('c1', 'c2', 'c3'), itemIds: ['someone-elses'] })],
    ['nothing', () => null],
  ])('refuses %s', async (_label, choose) => {
    expect(finalists.length).toBeLessThan(12);
    await expect(rerank(fakeStylist({ choose }), options)).rejects.toMatchObject({
      name: 'AiError',
      code: 'invalid_output',
    });
  });
});

describe('explainWithoutAi', () => {
  it('takes the outfits with the most points and gives each its own title', () => {
    const outfits = explainWithoutAi(finalists, party);
    expect(outfits.map(wearing)).toEqual(finalists.slice(0, 3).map(wearing));
    expect(new Set(outfits.map(({ title }) => title)).size).toBe(3);
    for (const { title, reason } of outfits) {
      expect(title.length).toBeLessThanOrEqual(OUTFIT_TITLE_MAX);
      expect(reason.length).toBeLessThanOrEqual(OUTFIT_REASON_MAX);
      expect(reason).toMatch(/\.$/);
    }
  });

  const explain = (pieces: Parameters<typeof wardrobe>, change = {}) => {
    const wanted = occasion(change);
    const [outfit] = explainWithoutAi(rankOutfits(wardrobe(...pieces), wanted, noHistory), wanted);
    return outfit;
  };

  it('says what the points show', () => {
    const wedding = {
      occasionType: 'wedding',
      formalityTarget: { min: 4, max: 5 },
      season: 'winter',
    } as const;
    const made: Parameters<typeof piece>[1] = { formality: 4, warmth: 3, occasions: ['wedding'] };
    const outfit = explain(
      [piece('kurta_pajama_set', { ...made, color: 'maroon' }), piece('mojaris', made)],
      wedding,
    );
    expect(outfit?.title).toBe('Traditional pick');
    expect(outfit?.reason).toBe(
      'It matches the festive dress code. Maroon and white go well together. The pieces are made for this kind of occasion.',
    );
  });

  it('is honest about an outfit that has little going for it', () => {
    const outfit = explain(
      [
        piece('tshirt', { formality: 1, occasions: [], color: 'red' }),
        piece('jeans', { formality: 1, occasions: [], color: 'orange' }),
        piece('sneakers', { formality: 1, occasions: [], color: 'pink' }),
      ],
      { formalityTarget: { min: 3, max: 4 } },
    );
    expect(outfit?.reason).toBe('This is the closest you have for this occasion.');
  });
});

describe('missingAdvice', () => {
  const coverage = (change: Partial<Record<Slot, Coverage>> = {}) => ({
    ...(Object.fromEntries(SLOTS.map((slot) => [slot, 'suitable'])) as Record<Slot, Coverage>),
    ...change,
  });
  const wedding = occasion({ occasionType: 'wedding', formalityTarget: { min: 4, max: 5 } });
  const interview = occasion({ occasionType: 'interview', formalityTarget: { min: 4, max: 5 } });
  const college = occasion({ occasionType: 'college', formalityTarget: { min: 2, max: 3 } });

  it('is nothing when three outfits fit', () => {
    expect(missingAdvice({ coverage: coverage(), outfitCount: 3, occasion: wedding })).toBeNull();
    // Accessories and layers are never needed
    const bare = coverage({ accessory: 'missing', outerwear: 'missing', one_piece: 'missing' });
    expect(missingAdvice({ coverage: bare, outfitCount: 3, occasion: wedding })).toBeNull();
  });

  it.each([
    [{ footwear: 'closest' }, 3, interview, /no formal shoes .* closest you own/],
    [{ top: 'closest', bottom: 'closest' }, 3, wedding, /no festive tops and bottoms/],
    [{}, 1, wedding, /^Only one outfit .* fits this\. More festive clothes/],
    [{}, 2, college, /^Only two outfits .* fit this\. More casual clothes/],
    [{ footwear: 'unsuitable' }, 0, interview, /Adding formal shoes/],
    [{ top: 'missing', one_piece: 'missing' }, 0, interview, /Adding formal clothes would/],
    [
      { top: 'missing', one_piece: 'missing', footwear: 'missing' },
      0,
      interview,
      /Adding formal clothes and shoes/,
    ],
    // Only mojaris, and only western clothes
    [{}, 0, college, /Adding casual clothes or shoes/],
  ] as const)('for %j and %i outfits', (change, outfitCount, wanted, expected) => {
    const advice = missingAdvice({ coverage: coverage(change), outfitCount, occasion: wanted });
    expect(advice).toMatch(expected);
  });
});
