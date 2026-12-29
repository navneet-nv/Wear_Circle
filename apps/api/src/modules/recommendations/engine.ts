import type { EngineMode, ParsedOccasion, RecommendRequest, UserProfile } from '@wearwise/shared';
import { AiError } from '../../ai/ai-error.ts';
import { PROMPT_VERSION } from '../../ai/prompts/outfit-rerank.v1.ts';
import type { LLMProvider } from '../../ai/provider.ts';
import type { Logger } from '../../lib/logger.ts';
import { explainWithoutAi } from './fallback.ts';
import { loadHistory } from './history.ts';
import { missingAdvice } from './missing-advice.ts';
import { createOccasionParser, type OccasionResult } from './occasion-parser.ts';
import { rankOutfits, type ScoredOutfit } from './outfit-ranking.ts';
import { rerank, type ExplainedOutfit } from './reranker.ts';
import { createCandidateFinder } from './retrieval.ts';
import { dateInIndia } from './season.ts';

// With 6 s for the occasion and 8 s for the choice, the AI can take 17 s at most
const EMBED_TIMEOUT_MS = 3000;

export type EngineInfo = {
  mode: EngineMode;
  occasionSource: OccasionResult['source'];
  promptVersion: string;
  latencyMs: number;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
};

export type Suggestion = {
  occasion: ParsedOccasion;
  outfits: ExplainedOutfit[];
  missingAdvice: string | null;
  engine: EngineInfo;
};

type Dependencies = {
  ai: Pick<LLMProvider, 'generateJson' | 'embed'>;
  logger: Logger;
  now?: () => Date;
};
type Preferences = Pick<UserProfile, 'avoidColors' | 'stylePrefs'>;
type Choice = Pick<EngineInfo, 'mode' | 'model' | 'tokensIn' | 'tokensOut'> & {
  outfits: ExplainedOutfit[];
};

/** The occasion as the rules see it: with the colours that the user never wears. */
export const withAvoidedColors = (
  occasion: ParsedOccasion,
  avoidColors: string[],
): ParsedOccasion => ({
  ...occasion,
  avoidColors: [...new Set([...occasion.avoidColors, ...avoidColors])],
});

/** From a sentence to finished outfits. Works without the AI, only with less taste. */
export function createEngine({ ai, logger, now = () => new Date() }: Dependencies) {
  const parseOccasion = createOccasionParser({ ai, logger, now });
  const getCandidates = createCandidateFinder({ logger });

  async function timed<T>(step: string, work: () => T | Promise<T>): Promise<T> {
    const startedAt = performance.now();
    try {
      return await work();
    } finally {
      const latencyMs = Math.round(performance.now() - startedAt);
      logger.info({ step, latencyMs }, 'recommendation step finished');
    }
  }

  /** The way on when the AI does not answer. Anything but an AiError is a mistake of ours. */
  function withoutAi(error: unknown, step: string): void {
    if (error instanceof AiError) logger.warn({ step, code: error.code }, 'continuing without ai');
    else logger.error({ err: error, step }, 'continuing without ai after an unexpected error');
  }

  async function embed({ summary }: ParsedOccasion): Promise<number[] | null> {
    try {
      const [embedding] = await ai.embed([summary], 'query', { timeoutMs: EMBED_TIMEOUT_MS });
      return embedding ?? null;
    } catch (error) {
      withoutAi(error, 'embed');
      return null;
    }
  }

  async function choose(
    userId: string,
    finalists: ScoredOutfit[],
    occasion: ParsedOccasion,
    stylePrefs: string[],
  ): Promise<Choice> {
    if (finalists.length === 0) return { mode: 'fallback', outfits: [] };
    try {
      const { data, model, tokensIn, tokensOut } = await rerank(ai, {
        userId,
        occasion,
        finalists,
        stylePrefs,
      });
      return {
        mode: 'llm',
        outfits: data,
        model,
        ...(tokensIn !== undefined && { tokensIn }),
        ...(tokensOut !== undefined && { tokensOut }),
      };
    } catch (error) {
      withoutAi(error, 'rerank');
      return { mode: 'fallback', outfits: explainWithoutAi(finalists, occasion) };
    }
  }

  return async function suggest(
    userId: string,
    input: RecommendRequest,
    { avoidColors, stylePrefs }: Preferences,
  ): Promise<Suggestion> {
    const startedAt = performance.now();
    const { occasion, source } = await timed('parse', () => parseOccasion(userId, input));
    // What the user never wears counts as much as what they typed. It is not part of the occasion.
    const wanted = withAvoidedColors(occasion, avoidColors);
    const embedding = await timed('embed', () => embed(occasion));
    const day = new Date(input.date ?? dateInIndia(now()));
    const [candidates, history] = await timed('retrieve', () =>
      Promise.all([
        getCandidates(userId, wanted, embedding),
        loadHistory(userId, { day, occasionType: occasion.occasionType }),
      ]),
    );
    const finalists = await timed('score', () => rankOutfits(candidates, wanted, history));
    const { outfits, ...choice } = await timed('rerank', () =>
      choose(userId, finalists, wanted, stylePrefs),
    );

    const engine: EngineInfo = {
      ...choice,
      occasionSource: source,
      promptVersion: PROMPT_VERSION,
      latencyMs: Math.round(performance.now() - startedAt),
    };
    logger.info({ ...engine, outfits: outfits.length }, 'recommendation finished');
    const advice = missingAdvice({
      coverage: candidates.coverage,
      outfitCount: outfits.length,
      occasion,
    });
    return { occasion, outfits, missingAdvice: advice, engine };
  };
}
