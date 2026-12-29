import { CATEGORIES, ItemAnalysisSchema, OCCASION_TYPES } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FAKE_ANALYSES } from '../../src/ai/fake-fixtures.ts';
import { createFakeProvider } from '../../src/ai/fake.ts';
import { createAi } from '../../src/ai/index.ts';
import { ITEM_ANALYSIS_PROMPT } from '../../src/ai/prompts/item-analysis.v1.ts';
import { parseEnv } from '../../src/config/env.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { validEnv } from '../helpers/test-app.ts';

const ai = createFakeProvider({ dimensions: 768 });
const analyse = (imageUrl: string) =>
  ai.analyseImage({ imageUrl, prompt: '', schema: ItemAnalysisSchema, timeoutMs: 1 });

describe('fake AI', () => {
  it.each(Object.entries(FAKE_ANALYSES))('has a valid fixture for %s', async (hint, fixture) => {
    expect((await analyse(`https://photos.test/${hint}-1.jpg`)).data).toEqual(fixture);
  });

  it('gives related texts closer vectors than unrelated ones', async () => {
    const [kurta = [], wedding = [], sneakers = []] = await ai.embed(
      ['navy festive kurta', 'festive kurta for a wedding', 'white running shoes'],
      'document',
    );
    const similarity = (a: number[], b: number[]) =>
      a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0);
    expect(kurta).toHaveLength(768);
    expect(similarity(kurta, kurta)).toBeCloseTo(1);
    expect(similarity(kurta, wedding)).toBeGreaterThan(similarity(kurta, sneakers));
  });

  it('answers JSON from the test, and otherwise fails like an outage', async () => {
    const args = { system: '', user: 'hi', schema: z.object({ n: z.number() }), timeoutMs: 1 };
    const scripted = createFakeProvider({ dimensions: 3, onJson: () => ({ n: 1 }) });
    expect((await scripted.generateJson(args)).data).toEqual({ n: 1 });
    await expect(ai.generateJson(args)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('is the one tests get, so they can never spend money', async () => {
    const env = parseEnv(validEnv);
    const chosen = createAi(env, createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }));
    const args = { imageUrl: 'kurta', prompt: '', schema: ItemAnalysisSchema, timeoutMs: 1 };
    expect((await chosen.analyseImage(args)).model).toBe('fake');
  });
});

describe('item analysis prompt', () => {
  it('lists every category and occasion the schema accepts', () => {
    const words = [...Object.values(CATEGORIES).flat(), ...OCCASION_TYPES];
    expect(words.filter((word) => !ITEM_ANALYSIS_PROMPT.includes(word))).toEqual([]);
  });
});
