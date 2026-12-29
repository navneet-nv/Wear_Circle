import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/ai/ai-error.ts';
import { createLogger } from '../../src/lib/logger.ts';
import { createEngine } from '../../src/modules/recommendations/engine.ts';
import { useTestDb } from '../helpers/test-db.ts';
import { seedWardrobe } from '../helpers/test-items.ts';
import { findProblems } from './checks.ts';
import { SCENARIOS } from './scenarios.ts';
import { WARDROBES, type WardrobeName } from './wardrobes.ts';

useTestDb();

// Without the AI: this is about our own rules, it is free, and it is the same every time
const noAi = {
  generateJson: () => Promise.reject(new AiError('unavailable', 'switched off')),
  embed: () => Promise.reject(new AiError('unavailable', 'switched off')),
};
const suggest = createEngine({
  ai: noAi,
  logger: createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }),
});

describe.each(Object.keys(WARDROBES) as WardrobeName[])('%s wardrobe', (name) => {
  it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
    '%s',
    async (_name, scenario) => {
      const user = new Types.ObjectId().toString();
      await seedWardrobe(user, WARDROBES[name]);
      const suggestion = await suggest(user, scenario.input, { avoidColors: [], stylePrefs: [] });
      expect(findProblems(scenario, suggestion, WARDROBES[name])).toEqual([]);
      expect(suggestion.engine.latencyMs).toBeLessThan(2000);
    },
  );
});

it('has the 20 occasions from the plan', () => {
  expect(new Set(SCENARIOS.map(({ name }) => name)).size).toBe(20);
});
