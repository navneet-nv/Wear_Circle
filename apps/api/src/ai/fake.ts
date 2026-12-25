import { AiError } from './ai-error.ts';
import { FAKE_ANALYSES } from './fake-fixtures.ts';
import type { LLMProvider, LLMResult } from './provider.ts';

const MODEL = 'fake';

type FakeOptions = {
  dimensions: number;
  /** Answers generateJson. Without it, that call fails the way an outage would. */
  onJson?: (args: { system: string; user: string }) => unknown;
};

function hash(text: string): number {
  let value = 2_166_136_261;
  for (const character of text) {
    value = Math.imul(value ^ (character.codePointAt(0) ?? 0), 16_777_619);
  }
  return value >>> 0;
}

/** Texts that share words get similar vectors, which is enough to test ranking with. */
function fakeEmbedding(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? ['']) {
    const slot = hash(word) % dimensions;
    vector[slot] = (vector[slot] ?? 0) + 1;
  }
  const length = Math.hypot(...vector);
  return vector.map((value) => value / length);
}

/** Free, instant and always the same. Used by every automated test. */
export function createFakeProvider({ dimensions, onJson }: FakeOptions): LLMProvider {
  const result = <T>(data: T): LLMResult<T> => ({
    data,
    model: MODEL,
    tokensIn: 0,
    tokensOut: 0,
    latencyMs: 0,
  });

  return {
    analyseImage({ imageUrl, schema }) {
      const hint = Object.entries(FAKE_ANALYSES).find(([key]) => imageUrl.includes(key));
      const analysis = hint?.[1] ?? FAKE_ANALYSES.kurta;
      return Promise.resolve(result(schema.parse(analysis)));
    },
    generateJson({ system, user, schema }) {
      if (!onJson) return Promise.reject(new AiError('unavailable', 'The fake AI has no answer'));
      const parsed = schema.safeParse(onJson({ system, user }));
      if (parsed.success) return Promise.resolve(result(parsed.data));
      return Promise.reject(new AiError('invalid_output', 'The fake answer breaks the schema'));
    },
    embed(texts) {
      return Promise.resolve(texts.map((text) => fakeEmbedding(text, dimensions)));
    },
  };
}
