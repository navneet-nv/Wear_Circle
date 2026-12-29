import type { LLMProvider } from '../ai/provider.ts';
import type { AuthProvider } from '../auth/auth-provider.ts';
import type { Env } from '../config/env.ts';
import type { Logger } from '../lib/logger.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import { createAccountPurge } from './account-purge.ts';
import { createAssetCleanup } from './asset-cleanup.ts';
import { createItemAnalysis } from './item-analysis.ts';
import { createItemEmbed } from './item-embed.ts';
import { createItemSweep } from './item-sweep.ts';
import type { Queues } from './queues.ts';
import type { Processors } from './workers.ts';

type Dependencies = {
  env: Pick<Env, 'AI_EMBEDDING_MODEL' | 'APP_ENV'>;
  ai: LLMProvider;
  auth: Pick<AuthProvider, 'deleteUser'>;
  storage: PhotoStorage;
  queues: Pick<Queues, 'add' | 'waiting'>;
  logger: Logger;
};

/** What each queue does. */
export function createProcessors(dependencies: Dependencies): Processors {
  const { env, ai, auth, storage, queues, logger } = dependencies;
  return {
    'item-analysis': createItemAnalysis({ ai, storage, queues }),
    'item-embed': createItemEmbed({ ai, embeddingModel: env.AI_EMBEDDING_MODEL }),
    'item-sweep': createItemSweep({ queues, logger }),
    'asset-cleanup': createAssetCleanup({ storage }),
    'account-purge': createAccountPurge({ env, storage, auth }),
  };
}
