import type { LLMProvider } from '../ai/provider.ts';
import type { Env } from '../config/env.ts';
import type { Logger } from '../lib/logger.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import { createAssetCleanup } from './asset-cleanup.ts';
import { createItemAnalysis } from './item-analysis.ts';
import { createItemEmbed } from './item-embed.ts';
import { createItemSweep } from './item-sweep.ts';
import type { Queues } from './queues.ts';
import type { Processors } from './workers.ts';

type Dependencies = {
  env: Pick<Env, 'AI_EMBEDDING_MODEL'>;
  ai: LLMProvider;
  storage: PhotoStorage;
  queues: Pick<Queues, 'add' | 'waiting'>;
  logger: Logger;
};

/** What each queue does. Task S4.6 adds the last one here. */
export function createProcessors({ env, ai, storage, queues, logger }: Dependencies): Processors {
  return {
    'item-analysis': createItemAnalysis({ ai, storage, queues }),
    'item-embed': createItemEmbed({ ai, embeddingModel: env.AI_EMBEDDING_MODEL }),
    'item-sweep': createItemSweep({ queues, logger }),
    'asset-cleanup': createAssetCleanup({ storage }),
  };
}
