import { MAX_PHOTO_BYTES, type Item } from '@wearwise/shared';
import { mongo } from 'mongoose';
import type { Env } from '../../config/env.ts';
import type { Queues } from '../../jobs/queues.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { isOwnPhotoId } from '../../storage/photo-ids.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { toItem } from './item.mapper.ts';
import type { ItemDoc } from './item.model.ts';
import * as itemRepo from './item.repo.ts';

export const MAX_ITEMS = 500;
const DUPLICATE_KEY = 11_000;

type ItemServiceDependencies = {
  env: Pick<Env, 'APP_ENV'>;
  storage: PhotoStorage;
  queues: Pick<Queues, 'add'>;
};

export type ItemService = {
  /** Turns an uploaded photo into a wardrobe item and starts its analysis. */
  register(userId: string, publicId: string): Promise<Item>;
};

export function createItemService(dependencies: ItemServiceDependencies): ItemService {
  const { env, storage, queues } = dependencies;

  // The same answer for "not yours" and "does not exist", so nobody can probe other folders
  const photoNotFound = () => notFound('We could not find this photo. Please upload it again.');

  async function createFromPhoto(userId: string, publicId: string): Promise<ItemDoc> {
    if ((await itemRepo.countLive(userId)) >= MAX_ITEMS) {
      const detail = `Your wardrobe is full (${MAX_ITEMS} items). Delete something first.`;
      throw conflict('wardrobe-full', detail);
    }
    const photo = await storage.findPhoto(publicId);
    if (!photo) throw photoNotFound();
    if (photo.bytes > MAX_PHOTO_BYTES) throw badRequest('This photo is larger than 10 MB.');

    try {
      return await itemRepo.create(userId, { image: photo });
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== DUPLICATE_KEY) throw error;
      // A parallel request registered it first, or it belongs to a deleted item
      const winner = await itemRepo.findByPublicId(userId, publicId);
      if (!winner) throw conflict('photo-already-used', 'This photo was already added.');
      return winner;
    }
  }

  return {
    async register(userId, publicId) {
      if (!isOwnPhotoId(env.APP_ENV, userId, publicId)) throw photoNotFound();
      const item =
        (await itemRepo.findByPublicId(userId, publicId)) ??
        (await createFromPhoto(userId, publicId));

      if (item.status === 'processing') {
        const itemId = item._id.toString();
        // The fixed job ID makes this safe to repeat, so a retry repairs a lost job
        await queues.add('item-analysis', { userId, itemId }, { jobId: `create-${itemId}` });
      }
      return toItem(item, storage);
    },
  };
}
