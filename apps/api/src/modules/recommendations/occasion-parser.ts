import {
  dateInIndia,
  ParsedOccasionSchema,
  type ParsedOccasion,
  type RecommendRequest,
} from '@wearcircle/shared';
import { AiError } from '../../ai/ai-error.ts';
import { OCCASION_PARSE_PROMPT, occasionMessage } from '../../ai/prompts/occasion-parse.v1.ts';
import type { LLMProvider } from '../../ai/provider.ts';
import type { Logger } from '../../lib/logger.ts';
import { parseWithRules } from './occasion-rules.ts';
import { seasonAtPlace, seasonInIndia } from './season.ts';

const LLM_TIMEOUT_MS = 6000;

export type OccasionResult = { occasion: ParsedOccasion; source: 'llm' | 'rules' };

type Dependencies = {
  ai: Pick<LLMProvider, 'generateJson'>;
  logger: Logger;
  now?: () => Date;
};

/** Turns "dost ki shaadi hai" into something the outfit scorer can work with. Never fails. */
export function createOccasionParser({ ai, logger, now = () => new Date() }: Dependencies) {
  async function parseWithLLM(userId: string, input: RecommendRequest): Promise<ParsedOccasion> {
    const today = dateInIndia(now());
    const season = seasonInIndia(input.date ?? today);
    const { data } = await ai.generateJson({
      system: OCCASION_PARSE_PROMPT,
      user: occasionMessage(input, { today, season }),
      schema: ParsedOccasionSchema,
      timeoutMs: LLM_TIMEOUT_MS,
      endUser: userId,
    });
    return {
      ...data,
      // The AI sees "Shimla in June" and says summer, so the hills are left to us
      season: seasonAtPlace(data.season, input),
      // What the user picked in the form is certain, whatever the AI made of it
      timeOfDay: input.timeOfDay ?? data.timeOfDay,
      setting: input.setting ?? data.setting,
    };
  }

  return async function parseOccasion(
    userId: string,
    input: RecommendRequest,
  ): Promise<OccasionResult> {
    try {
      return { occasion: await parseWithLLM(userId, input), source: 'llm' };
    } catch (error) {
      if (error instanceof AiError) {
        logger.warn({ code: error.code }, 'occasion parsed by rules: the ai did not answer');
      } else {
        logger.error({ err: error }, 'occasion parsed by rules: unexpected error');
      }
      return { occasion: parseWithRules(input, now()), source: 'rules' };
    }
  };
}
