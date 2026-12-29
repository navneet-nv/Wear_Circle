import { SLOTS, type ItemAttributes, type Slot } from '@wearcircle/shared';
import mongoose, { type PipelineStage } from 'mongoose';
import { ItemModel, type ItemDoc } from './item.model.ts';
import { live } from './item.repo.ts';
import { ITEM_VECTOR_INDEX } from './vector-index.ts';

// What the outfit engine reads. All of it is about one user's clothes that can be worn now.
const wearable = (userId: string) => ({ ...live(userId), status: 'ready' as const });

export type WearableItem = {
  id: string;
  attributes: ItemAttributes;
  stats: ItemDoc['stats'];
};

/** Everything the user can wear, without the embeddings. A wardrobe has at most 500 items. */
export async function findWearable(userId: string): Promise<WearableItem[]> {
  const items = await ItemModel.find(wearable(userId))
    .select({ attributes: 1, stats: 1 })
    .lean<Pick<ItemDoc, '_id' | 'attributes' | 'stats'>[]>();
  return items.flatMap(({ _id, attributes, stats }) =>
    attributes ? [{ id: _id.toString(), attributes, stats }] : [],
  );
}

/** How many items of each kind the user can wear. */
export async function countWearable(userId: string): Promise<Record<Slot, number>> {
  const rows = await ItemModel.aggregate<{ _id: Slot; count: number }>([
    // Mongoose does not convert values in here, and a text never equals an ObjectId
    { $match: { ...wearable(userId), userId: new mongoose.Types.ObjectId(userId) } },
    { $group: { _id: '$attributes.slot', count: { $sum: 1 } } },
  ]);
  const countOf = (slot: Slot) => rows.find(({ _id }) => _id === slot)?.count ?? 0;
  return Object.fromEntries(SLOTS.map((slot) => [slot, countOf(slot)])) as Record<Slot, number>;
}

export async function findEmbeddings(
  userId: string,
  itemIds: string[],
): Promise<{ id: string; embedding: number[] }[]> {
  const items = await ItemModel.find({
    ...wearable(userId),
    _id: mongoose.trusted({ $in: itemIds }),
  })
    .select({ embedding: 1 })
    .lean<Pick<ItemDoc, '_id' | 'embedding'>[]>();
  return items.flatMap(({ _id, embedding }) =>
    embedding ? [{ id: _id.toString(), embedding }] : [],
  );
}

export type MeaningSearch = {
  slot: Slot;
  formalities: number[];
  embedding: number[];
  limit: number;
};

/** Built apart from the query, because no database in our tests can run it. */
export function meaningSearchPipeline(
  userId: string,
  { slot, formalities, embedding, limit }: MeaningSearch,
): [PipelineStage.VectorSearch, PipelineStage.Project] {
  return [
    {
      $vectorSearch: {
        index: ITEM_VECTOR_INDEX,
        path: 'embedding',
        queryVector: embedding,
        // Looks at every item that passes the filter. One wardrobe is small, so nothing is missed.
        exact: true,
        limit,
        filter: {
          $and: [
            // Mongoose does not convert values in here, and a text never equals an ObjectId
            { userId: new mongoose.Types.ObjectId(userId) },
            { status: 'ready' },
            { 'attributes.slot': slot },
            { 'attributes.formality': { $in: formalities } },
            { deletedAt: { $exists: false } },
          ],
        },
      },
    },
    { $project: { score: { $meta: 'vectorSearchScore' } } },
  ];
}

/**
 * The items of a slot whose description is closest to a text. Needs Atlas and its search index:
 * other databases throw, and without the index the result is empty.
 */
export async function searchByMeaning(
  userId: string,
  search: MeaningSearch,
): Promise<{ id: string; similarity: number }[]> {
  const rows = await ItemModel.aggregate<{ _id: mongoose.Types.ObjectId; score: number }>(
    meaningSearchPipeline(userId, search),
  );
  // Atlas moves the cosine from -1..1 to 0..1
  return rows.map(({ _id, score }) => ({ id: _id.toString(), similarity: 2 * score - 1 }));
}
