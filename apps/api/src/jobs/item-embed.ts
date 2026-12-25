import type { LLMProvider } from '../ai/provider.ts';
import { embeddingText } from '../modules/items/embedding-text.ts';
import * as itemRepo from '../modules/items/item.repo.ts';
import { failItemWhenOver } from './fail-item.ts';
import type { Processor } from './workers.ts';

type Dependencies = { ai: Pick<LLMProvider, 'embed'>; embeddingModel: string };

/** Turns an item's attributes into a vector, so it can be found by meaning. Makes it ready. */
export function createItemEmbed({ ai, embeddingModel }: Dependencies): Processor<'item-embed'> {
  return async ({ userId, itemId }, run) => {
    await failItemWhenOver({ userId, itemId, run, reasonFor: () => 'ai_error' }, async () => {
      const item = await itemRepo.findById(userId, itemId);
      if (!item?.attributes) return;

      const [embedding] = await ai.embed([embeddingText(item.attributes)], 'document');
      if (!embedding) throw new Error('The AI returned no embedding');
      const saved = await itemRepo.setEmbedding(userId, item, { embedding, embeddingModel });
      // The next attempt reads the new text, or finds that the item is gone
      if (!saved) throw new Error('The item changed while it was being embedded');
    });
  };
}
