import type { AiEnv, Env } from '../config/env.ts';
import type { Logger } from '../lib/logger.ts';
import { createFakeProvider } from './fake.ts';
import { createOpenAiProvider } from './openai.ts';
import type { LLMProvider } from './provider.ts';

/** Tests never reach a real AI, so they are free and give the same result every time. */
export function createAi(env: AiEnv & Pick<Env, 'NODE_ENV'>, logger: Logger): LLMProvider {
  if (env.NODE_ENV === 'test') return createFakeProvider({ dimensions: env.EMBEDDING_DIMS });
  return createOpenAiProvider({ env, logger });
}
