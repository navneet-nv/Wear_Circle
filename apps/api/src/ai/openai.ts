import { createHash } from 'node:crypto';
import OpenAI from 'openai';
import { z } from 'zod';
import type { AiEnv } from '../config/env.ts';
import type { Logger } from '../lib/logger.ts';
import { AiError } from './ai-error.ts';
import { fetchImageAsDataUrl } from './fetch-image.ts';
import type { LLMProvider, LLMResult } from './provider.ts';
import { toStrictJsonSchema, withoutOptionalNulls } from './strict-schema.ts';

type Input = OpenAI.Responses.ResponseInput;
type Response = OpenAI.Responses.Response;

// Our longest answer is a few hundred tokens; this only stops a runaway one from costing money
const MAX_OUTPUT_TOKENS = 3000;
const EMBED_TIMEOUT_MS = 10_000;
// The SDK waits with jitter and follows Retry-After, for connection errors, 429 and 5xx
const RETRIES = 1;
const ANSWERS = 2;

type OpenAiOptions = {
  env: AiEnv;
  logger: Logger;
  /** Tests pass a fake one, so the real SDK runs without a network. */
  fetch?: typeof fetch;
};

/** Error messages name the status only: the originals can quote parts of the key or the request. */
function toAiError(error: unknown, signal: AbortSignal): unknown {
  if (error instanceof AiError) return error;
  if (signal.aborted) return new AiError('timeout', 'The AI took too long to answer');
  if (!(error instanceof OpenAI.APIError)) return error;

  const status = error.status as number | undefined;
  const details = `OpenAI answered ${status ?? 'nothing'} (${error.code ?? 'no code'})`;
  if (error.code === 'insufficient_quota') return new AiError('out_of_credit', details);
  if (status === 401 || status === 403 || status === 404) {
    return new AiError('misconfigured', details);
  }
  if (status === 400 || status === 413 || status === 422) return new AiError('rejected', details);
  return new AiError('unavailable', details);
}

function readAnswer(response: Response): string {
  const parts = response.output.flatMap((item) => (item.type === 'message' ? item.content : []));
  const refused = parts.some((part) => part.type === 'refusal');
  if (refused || response.incomplete_details?.reason === 'content_filter') {
    throw new AiError('refused', 'The AI declined to answer');
  }
  return response.output_text;
}

function parseAnswer<T>(text: string, schema: z.ZodType<T>) {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'The answer is not complete, valid JSON.' } as const;
  }
  const result = schema.safeParse(withoutOptionalNulls(json, schema));
  if (result.success) return { ok: true, data: result.data } as const;
  return { ok: false, problem: z.prettifyError(result.error) } as const;
}

export function createOpenAiProvider({ env, logger, fetch: fetchFn }: OpenAiOptions): LLMProvider {
  const client = new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    maxRetries: RETRIES,
    ...(fetchFn && { fetch: fetchFn }),
  });

  type AskOptions<T> = {
    task: 'image' | 'json';
    model: string;
    input: Input;
    schema: z.ZodType<T>;
    signal: AbortSignal;
    startedAt: number;
    endUser: string | undefined;
  };

  async function ask<T>(options: AskOptions<T>): Promise<LLMResult<T>> {
    const { task, model, schema, signal, startedAt, endUser } = options;
    let input = options.input;
    let tokensIn = 0;
    let tokensOut = 0;

    for (let answer = 1; answer <= ANSWERS; answer++) {
      const response = await client.responses.create(
        {
          model,
          input,
          text: {
            format: {
              type: 'json_schema',
              name: 'answer',
              strict: true,
              schema: toStrictJsonSchema(schema),
            },
          },
          reasoning: { effort: env.AI_REASONING_EFFORT },
          max_output_tokens: MAX_OUTPUT_TOKENS,
          // OpenAI keeps requests for at least 30 days unless told not to. These hold private photos.
          store: false,
          ...(endUser && {
            safety_identifier: createHash('sha256').update(endUser).digest('hex'),
          }),
        },
        { signal },
      );
      tokensIn += response.usage?.input_tokens ?? 0;
      tokensOut += response.usage?.output_tokens ?? 0;

      const text = readAnswer(response);
      const parsed = parseAnswer(text, schema);
      const latencyMs = Math.round(performance.now() - startedAt);
      logger.info(
        { task, model, latencyMs, tokensIn, tokensOut, answer, valid: parsed.ok },
        'ai call finished',
      );
      if (parsed.ok) return { data: parsed.data, model, tokensIn, tokensOut, latencyMs };

      input = [
        ...input,
        { role: 'assistant', content: text },
        {
          role: 'user',
          content: `That answer breaks these rules:\n${parsed.problem}\nSend the whole corrected JSON.`,
        },
      ];
    }
    throw new AiError('invalid_output', 'The AI gave two answers that do not fit the schema');
  }

  async function withTimeLimit<T>(
    timeoutMs: number,
    call: (signal: AbortSignal, startedAt: number) => Promise<T>,
  ): Promise<T> {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      return await call(signal, performance.now());
    } catch (error) {
      throw toAiError(error, signal);
    }
  }

  return {
    analyseImage({ imageUrl, prompt, schema, timeoutMs, endUser }) {
      return withTimeLimit(timeoutMs, async (signal, startedAt) => {
        const image = await fetchImageAsDataUrl(imageUrl, signal, fetchFn ?? fetch);
        const input: Input = [
          { role: 'system', content: prompt },
          { role: 'user', content: [{ type: 'input_image', image_url: image, detail: 'high' }] },
        ];
        const model = env.AI_VISION_MODEL;
        return ask({ task: 'image', model, input, schema, signal, startedAt, endUser });
      });
    },

    generateJson({ system, user, schema, timeoutMs, endUser }) {
      return withTimeLimit(timeoutMs, (signal, startedAt) => {
        const input: Input = [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ];
        const model = env.AI_TEXT_MODEL;
        return ask({ task: 'json', model, input, schema, signal, startedAt, endUser });
      });
    },

    // OpenAI has one kind of embedding, so `purpose` makes no difference here
    embed(texts, _purpose, { timeoutMs = EMBED_TIMEOUT_MS } = {}) {
      if (texts.length === 0) return Promise.resolve([]);
      return withTimeLimit(timeoutMs, async (signal, startedAt) => {
        const model = env.AI_EMBEDDING_MODEL;
        const { data, usage } = await client.embeddings.create(
          { model, input: texts, dimensions: env.EMBEDDING_DIMS, encoding_format: 'float' },
          { signal },
        );
        const latencyMs = Math.round(performance.now() - startedAt);
        logger.info(
          { task: 'embed', model, latencyMs, tokensIn: usage.prompt_tokens },
          'ai call finished',
        );

        // Results may come back in any order; `index` says which text each one belongs to
        const vectors = texts.map((_, index) => data.find((row) => row.index === index)?.embedding);
        return vectors.map((vector) => {
          if (vector?.length === env.EMBEDDING_DIMS) return vector;
          throw new AiError('invalid_output', 'An embedding is missing or has the wrong length');
        });
      });
    },
  };
}
