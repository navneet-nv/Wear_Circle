import {
  OUTFIT_REASON_MAX,
  OUTFIT_TITLE_MAX,
  OUTFITS_PER_ANSWER,
  type ParsedOccasion,
} from '@wearcircle/shared';
import { z } from 'zod';
import {
  OUTFIT_RERANK_PROMPT,
  rerankMessage,
  type OutfitForPrompt,
} from '../../ai/prompts/outfit-rerank.v1.ts';
import type { LLMProvider, LLMResult } from '../../ai/provider.ts';
import { FINALISTS, type ScoredOutfit } from './outfit-ranking.ts';
import { mainItems } from './outfit.ts';

const TIMEOUT_MS = 8000;

/** An outfit with the words that go with it. */
export type ExplainedOutfit = ScoredOutfit & { title: string; reason: string };

const idOf = (index: number) => `c${index + 1}`;

// The same for every request, because OpenAI needs seconds to prepare a schema it has not seen
const PickSchema = z.strictObject({
  candidateId: z.enum(Array.from({ length: FINALISTS }, (_, index) => idOf(index))),
  title: z.string().trim().min(1).max(OUTFIT_TITLE_MAX),
  reason: z.string().trim().min(1).max(OUTFIT_REASON_MAX),
});
const AnswerSchema = z.strictObject({
  picks: z.array(PickSchema).min(1).max(OUTFITS_PER_ANSWER),
});

/** The rules that depend on the request. A broken one is sent back to the AI once, like any other. */
function answerFor(count: number, pick: number) {
  return AnswerSchema.superRefine(({ picks }, ctx) => {
    const ids = picks.map(({ candidateId }) => candidateId);
    const known = new Set(Array.from({ length: count }, (_, index) => idOf(index)));
    const addIssue = (message: string) =>
      ctx.addIssue({ code: 'custom', path: ['picks'], message });
    if (ids.length !== pick) addIssue(`Pick exactly ${pick}`);
    if (new Set(ids).size !== ids.length) addIssue('Use each id once');
    if (ids.some((id) => !known.has(id))) addIssue(`Use only the ids ${[...known].join(', ')}`);
  });
}

function describe(outfit: ScoredOutfit, index: number): OutfitForPrompt {
  const items = [...mainItems(outfit), ...outfit.accessories].map(({ attributes }) => ({
    name: attributes.name,
    kind: attributes.category.replaceAll('_', ' '),
    colors: attributes.colors.map(({ name }) => name),
    pattern: attributes.pattern,
    formality: attributes.formality,
    warmth: attributes.warmth,
  }));
  return { id: idOf(index), points: Math.round(outfit.score.total), items };
}

type RerankOptions = {
  userId: string;
  occasion: ParsedOccasion;
  finalists: ScoredOutfit[];
  stylePrefs: string[];
};

/**
 * Lets the AI choose among outfits that we built, and explain its choice. It returns IDs, never
 * clothes, so it cannot invent anything. Throws when there is no usable answer.
 */
export async function rerank(
  ai: Pick<LLMProvider, 'generateJson'>,
  { userId, occasion, finalists, stylePrefs }: RerankOptions,
): Promise<LLMResult<ExplainedOutfit[]>> {
  const pick = Math.min(OUTFITS_PER_ANSWER, finalists.length);
  const result = await ai.generateJson({
    system: OUTFIT_RERANK_PROMPT,
    user: rerankMessage({ occasion, outfits: finalists.map(describe), pick, stylePrefs }),
    schema: answerFor(finalists.length, pick),
    timeoutMs: TIMEOUT_MS,
    endUser: userId,
  });
  const byId = new Map(finalists.map((outfit, index) => [idOf(index), outfit]));
  const outfits = result.data.picks.flatMap(({ candidateId, title, reason }) => {
    const outfit = byId.get(candidateId);
    return outfit ? [{ ...outfit, title, reason }] : [];
  });
  return { ...result, data: outfits };
}
