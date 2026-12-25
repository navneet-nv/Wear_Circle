import { describe, expect, it } from 'vitest';
import { parseAiEnv, parseEnv } from '../src/config/env.ts';
import { validEnv } from './helpers/test-app.ts';

describe('parseEnv', () => {
  it('fills in defaults', () => {
    expect(parseEnv(validEnv)).toMatchObject({
      PORT: 4000,
      EMBEDDING_DIMS: 768,
      RUN_WORKER_IN_PROCESS: false,
    });
  });

  it('lists every missing variable, counting empty ones as missing', () => {
    const env = { ...validEnv, MONGODB_URI: '', CLERK_SECRET_KEY: undefined };
    expect(() => parseEnv(env)).toThrow(/MONGODB_URI: missing[\s\S]*CLERK_SECRET_KEY: missing/);
  });

  it('never prints the value of a bad variable', () => {
    const attempt = () => parseEnv({ ...validEnv, CLERK_SECRET_KEY: 'my-real-secret' });
    expect(attempt).toThrow(/CLERK_SECRET_KEY/);
    expect(attempt).not.toThrow(/my-real-secret/);
  });

  it('rejects a preview origin pattern that is not anchored', () => {
    const env = { ...validEnv, WEB_PREVIEW_ORIGIN_PATTERN: 'vercel\\.app' };
    expect(() => parseEnv(env)).toThrow(/WEB_PREVIEW_ORIGIN_PATTERN/);
  });
});

describe('parseAiEnv', () => {
  it('needs only the AI settings, so photos can be tested before anything else is set up', () => {
    const { OPENAI_API_KEY, AI_VISION_MODEL, AI_TEXT_MODEL, AI_EMBEDDING_MODEL } = validEnv;
    const onlyAi = { OPENAI_API_KEY, AI_VISION_MODEL, AI_TEXT_MODEL, AI_EMBEDDING_MODEL };
    expect(parseAiEnv(onlyAi)).toMatchObject({ EMBEDDING_DIMS: 768, AI_REASONING_EFFORT: 'none' });
    expect(() => parseEnv(onlyAi)).toThrow(/MONGODB_URI/);
    expect(() => parseAiEnv({ ...onlyAi, OPENAI_API_KEY: '' })).toThrow(/OPENAI_API_KEY: missing/);
  });
});
