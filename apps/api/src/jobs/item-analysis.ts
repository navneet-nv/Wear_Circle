import { ItemAnalysisSchema, type ItemFailureReason } from '@wearcircle/shared';
import { AiError } from '../ai/ai-error.ts';
import { ITEM_ANALYSIS_PROMPT, PROMPT_VERSION } from '../ai/prompts/item-analysis.v1.ts';
import type { LLMProvider } from '../ai/provider.ts';
import * as itemRepo from '../modules/items/item.repo.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import { failItemWhenOver } from './fail-item.ts';
import type { Queues } from './queues.ts';
import type { Processor } from './workers.ts';

/** Covers the download, the answer, and one retry or correction. */
const TIMEOUT_MS = 40_000;
/** Below this the AI is guessing, and wrong tags are worse than asking for a better photo. */
const MIN_CONFIDENCE = 0.3;

type Dependencies = {
  ai: Pick<LLMProvider, 'analyseImage'>;
  storage: Pick<PhotoStorage, 'photoUrl'>;
  queues: Pick<Queues, 'add'>;
};

function reasonFor(error: unknown): ItemFailureReason {
  const blamesPhoto =
    error instanceof AiError && (error.code === 'rejected' || error.code === 'refused');
  return blamesPhoto ? 'unreadable_image' : 'ai_error';
}

/** Reads the photo of a new item and fills in its attributes. The embedding job finishes it. */
export function createItemAnalysis({
  ai,
  storage,
  queues,
}: Dependencies): Processor<'item-analysis'> {
  return async ({ userId, itemId, force = false }, run) => {
    const item = await itemRepo.findById(userId, itemId);
    // Deleted, or a second job for work that is already done. Never pay for the same answer twice.
    if (item?.status !== 'processing') return;

    if (item.attributesSource === 'user_edited' && !force) {
      await queues.add('item-embed', { userId, itemId });
      return;
    }

    await failItemWhenOver({ userId, itemId, run, reasonFor }, async () => {
      const { data, model } = await ai.analyseImage({
        imageUrl: storage.photoUrl(item.image.publicId, 'analysis'),
        prompt: ITEM_ANALYSIS_PROMPT,
        schema: ItemAnalysisSchema,
        timeoutMs: TIMEOUT_MS,
        endUser: userId,
      });
      const { isClothing, confidence, attributes } = data;
      if (!isClothing) return itemRepo.markFailed(userId, itemId, 'not_clothing');
      if (!attributes || confidence < MIN_CONFIDENCE) {
        return itemRepo.markFailed(userId, itemId, 'unreadable_image');
      }

      const saved = await itemRepo.setAnalysis(
        userId,
        itemId,
        {
          attributes,
          ai: { model, promptVersion: PROMPT_VERSION, confidence, analysedAt: new Date() },
        },
        { overwriteUserEdits: force },
      );
      // Null when it was deleted or edited in the meantime. An edit brings its own embedding job.
      if (saved) await queues.add('item-embed', { userId, itemId });
    });
  };
}
