import type { ParsedOccasion } from '@wearcircle/shared';
import { createFakeProvider } from '../../src/ai/fake.ts';
import {
  OUTFIT_RERANK_PROMPT,
  type OutfitForPrompt,
} from '../../src/ai/prompts/outfit-rerank.v1.ts';
import type { LLMProvider } from '../../src/ai/provider.ts';
import { occasion } from './outfits.ts';

/** What the AI is asked when it chooses among outfits. */
export type RerankQuestion = { pick: number; outfits: OutfitForPrompt[]; likes: string[] };

/** Picks from the end, so that a test can tell the AI's choice from the one with most points. */
export const pickLast = ({ pick, outfits }: RerankQuestion) => ({
  picks: outfits.slice(-pick).map(({ id, items }) => ({
    candidateId: id,
    title: `Choice ${id}`,
    reason: `The ${items[0]?.name ?? 'outfit'} suits this.`,
  })),
});

type StylistOptions = {
  parse?: () => ParsedOccasion;
  choose?: (question: RerankQuestion) => unknown;
};

/** A fake AI that answers both questions of the engine. */
export function fakeStylist({ parse = occasion, choose = pickLast }: StylistOptions = {}) {
  return createFakeProvider({
    dimensions: 8,
    onJson: ({ system, user }) =>
      system === OUTFIT_RERANK_PROMPT ? choose(JSON.parse(user) as RerankQuestion) : parse(),
  }) satisfies LLMProvider;
}
