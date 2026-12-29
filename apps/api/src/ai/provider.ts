import type { z } from 'zod';

export type LLMResult<T> = {
  data: T;
  model: string;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs: number;
};

type CommonArgs<T> = {
  schema: z.ZodType<T>;
  /** For the whole call, including retries. */
  timeoutMs: number;
  /** Our user ID. Sent only as a hash, so the provider can block one abuser instead of all of us. */
  endUser?: string;
};

/** What the app needs from an AI service. Every answer is validated before it is returned. */
export interface LLMProvider {
  analyseImage<T>(
    args: CommonArgs<T> & { imageUrl: string; prompt: string },
  ): Promise<LLMResult<T>>;
  generateJson<T>(args: CommonArgs<T> & { system: string; user: string }): Promise<LLMResult<T>>;
  /** `timeoutMs` is for callers that cannot wait as long as a background job can. */
  embed(
    texts: string[],
    purpose: 'document' | 'query',
    options?: { timeoutMs?: number },
  ): Promise<number[][]>;
}
