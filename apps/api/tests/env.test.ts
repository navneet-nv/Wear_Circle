import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.ts';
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
