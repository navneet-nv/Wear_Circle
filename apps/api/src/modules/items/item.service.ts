import {
  MAX_PHOTO_BYTES,
  type DeletedItems,
  type Item,
  type ItemPage,
  type ItemSummary,
  type ListItemsQuery,
  type UpdateItem,
} from '@wearcircle/shared';
import { mongo } from 'mongoose';
import type { Env } from '../../config/env.ts';
import type { Queues } from '../../jobs/queues.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import { isOwnPhotoId } from '../../storage/photo-ids.ts';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import { countWearable } from './item-candidates.repo.ts';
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
  list(userId: string, query: ListItemsQuery): Promise<ItemPage>;
  /** How many items can be worn now, in all and of each kind. */
  summarise(userId: string): Promise<ItemSummary>;
  get(userId: string, itemId: string): Promise<Item>;
  update(userId: string, itemId: string, patch: UpdateItem): Promise<Item>;
  /** Asks the AI again. `force` allows it to replace what the user has edited. */
  reanalyse(userId: string, itemId: string, options: { force: boolean }): Promise<Item>;
  /** Hides the item. The sweep removes it and its photo when it can no longer be restored. */
  remove(userId: string, itemId: string): Promise<void>;
  listDeleted(userId: string): Promise<DeletedItems>;
  restore(userId: string, itemId: string): Promise<Item>;
};

export function createItemService(dependencies: ItemServiceDependencies): ItemService {
  const { env, storage, queues } = dependencies;

  // The same answer for "not yours" and "does not exist", so nobody can probe for others' data
  const photoNotFound = () => notFound('We could not find this photo. Please upload it again.');
  const itemNotFound = () => notFound('We could not find this item.');

  async function requireRoom(userId: string): Promise<void> {
    if ((await itemRepo.countLive(userId)) < MAX_ITEMS) return;
    const detail = `Your wardrobe is full (${MAX_ITEMS} items). Delete something first.`;
    throw conflict('wardrobe-full', detail);
  }

  async function requireItem(userId: string, itemId: string): Promise<ItemDoc> {
    const item = await itemRepo.findById(userId, itemId);
    if (!item) throw itemNotFound();
    return item;
  }

  async function createFromPhoto(userId: string, publicId: string): Promise<ItemDoc> {
    await requireRoom(userId);
    const photo = await storage.findPhoto(publicId);
    if (!photo) throw photoNotFound();
    if (photo.bytes > MAX_PHOTO_BYTES)
      throw badRequest('This photo is larger than 10 MB. Please choose a smaller one.');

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

    async list(userId, query) {
      const { items, nextCursor } = await itemRepo.list(userId, query);
      return { data: items.map((item) => toItem(item, storage)), nextCursor };
    },

    async summarise(userId) {
      const slots = await countWearable(userId);
      return { total: Object.values(slots).reduce((sum, count) => sum + count, 0), slots };
    },

    async get(userId, itemId) {
      return toItem(await requireItem(userId, itemId), storage);
    },

    async update(userId, itemId, patch) {
      const item = await itemRepo.update(userId, itemId, patch);
      if (!item) {
        const { status } = await requireItem(userId, itemId);
        const detail =
          status === 'processing'
            ? 'This item is still being analysed. Try again in a moment.'
            : 'This item could not be analysed yet. Analyse it again first.';
        throw conflict('item-not-ready', detail);
      }
      if (patch.attributes) await queues.add('item-embed', { userId, itemId });
      return toItem(item, storage);
    },

    async reanalyse(userId, itemId, { force }) {
      const item = await itemRepo.startAnalysis(userId, itemId, { force });
      if (item) {
        await queues.add('item-analysis', { userId, itemId, force });
        return toItem(item, storage);
      }
      const current = await requireItem(userId, itemId);
      // A second tap on the button: the first one is still running
      if (current.status === 'processing') return toItem(current, storage);
      if (current.status === 'archived') {
        throw conflict('item-archived', 'Take this item out of the archive first.');
      }
      throw conflict('item-edited', 'You edited this item. Analysing it replaces your changes.');
    },

    async remove(userId, itemId) {
      if (await itemRepo.softDelete(userId, itemId)) return;
      if (!(await itemRepo.isDeleted(userId, itemId))) throw itemNotFound();
    },

    async listDeleted(userId) {
      const items = await itemRepo.listDeleted(userId);
      return { data: items.map((item) => toItem(item, storage)) };
    },

    async restore(userId, itemId) {
      const existing = await itemRepo.findById(userId, itemId);
      if (existing) return toItem(existing, storage);

      await requireRoom(userId);
      const item = await itemRepo.restore(userId, itemId);
      if (!item) throw itemNotFound();
      // Its analysis was skipped while it was deleted
      if (item.status === 'processing') await queues.add('item-analysis', { userId, itemId });
      return toItem(item, storage);
    },
  };
}
