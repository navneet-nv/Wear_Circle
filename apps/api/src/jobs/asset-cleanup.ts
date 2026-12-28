import * as itemRepo from '../modules/items/item.repo.ts';
import type { PhotoStorage } from '../storage/photo-storage.ts';
import type { Processor } from './workers.ts';

type Dependencies = { storage: Pick<PhotoStorage, 'deletePhoto'> };

/** Removes a deleted item for good, once it can no longer be restored. */
export function createAssetCleanup({ storage }: Dependencies): Processor<'asset-cleanup'> {
  return async ({ userId, itemId }) => {
    const publicId = await itemRepo.findExpiredPhoto(userId, itemId);
    if (!publicId) return;
    // The photo goes first. The other way round, a failure would leave a photo nobody knows about.
    await storage.deletePhoto(publicId);
    await itemRepo.purge(userId, itemId);
  };
}
