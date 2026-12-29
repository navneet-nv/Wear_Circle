import { randomUUID } from 'node:crypto';
import {
  ItemAttributesSchema,
  type Category,
  type ItemAttributes,
  type Slot,
} from '@wearcircle/shared';
import { FAKE_ANALYSES } from '../../src/ai/fake-fixtures.ts';
import { ItemModel, type ItemDoc } from '../../src/modules/items/item.model.ts';
import * as itemRepo from '../../src/modules/items/item.repo.ts';

/** A freshly registered item. The fake AI recognises what is in the photo by the hint in its ID. */
export async function newItem(
  userId: string,
  hint: keyof typeof FAKE_ANALYSES = 'kurta',
): Promise<string> {
  const image = {
    publicId: `wearwise/test/users/${userId}/${hint}-${randomUUID()}`,
    secureUrl: 'https://images.test/original.jpg',
    width: 800,
    height: 1000,
    bytes: 1000,
    format: 'jpg',
  };
  return (await itemRepo.create(userId, { image }))._id.toString();
}

/** An item as the worker leaves it. */
export async function readyItem(
  userId: string,
  hint: 'kurta' | 'sneakers' | 'trousers' | 'saree' = 'kurta',
): Promise<string> {
  const id = await newItem(userId, hint);
  const { attributes } = FAKE_ANALYSES[hint];
  if (!attributes) throw new Error('this fixture has no attributes');
  const ai = { model: 'fake', promptVersion: 'v1', confidence: 0.9, analysedAt: new Date() };
  const item = await itemRepo.setAnalysis(userId, id, { attributes, ai });
  if (!item) throw new Error('the item was not analysed');
  await itemRepo.setEmbedding(userId, item, { embedding: [1, 0], embeddingModel: 'fake' });
  return id;
}

/** Everything stored about an item, whoever owns it, including the embedding and deleted ones. */
export async function stored(itemId: string): Promise<ItemDoc> {
  return ItemModel.findById(itemId).select('+embedding').orFail().lean<ItemDoc>();
}

/** As if nothing happened to the item for this long. Skips mongoose, which would set the time. */
export async function lastChanged(itemId: string, msAgo: number): Promise<void> {
  const { _id } = await stored(itemId);
  await ItemModel.collection.updateOne(
    { _id },
    { $set: { updatedAt: new Date(Date.now() - msAgo) } },
  );
}

export type SeedItem = Partial<ItemAttributes> & {
  embedding?: number[];
  stats?: ItemDoc['stats'];
  status?: ItemDoc['status'];
  deletedAt?: Date;
};

const CATEGORY = {
  top: 'shirt',
  bottom: 'trousers',
  one_piece: 'dress',
  outerwear: 'blazer',
  footwear: 'loafers',
  accessory: 'watch',
} as const satisfies Record<Slot, Category>;

/** Fills a wardrobe in one step, for tests that need many different items. Returns their IDs. */
export async function seedWardrobe(userId: string, items: SeedItem[]): Promise<string[]> {
  const docs = items.map(({ embedding, stats, status = 'ready', deletedAt, ...attributes }) => {
    const slot = attributes.slot ?? 'top';
    const complete = ItemAttributesSchema.parse({
      name: `Test ${slot}`,
      slot,
      category: CATEGORY[slot],
      colors: [{ name: 'white', hex: '#ffffff', share: 1 }],
      pattern: 'solid',
      formality: 3,
      warmth: 2,
      seasons: ['all'],
      occasions: [],
      styleTags: [],
      description: `A test ${slot}.`,
      ...attributes,
    });
    return {
      userId,
      status,
      image: {
        publicId: `wearwise/test/users/${userId}/${randomUUID()}`,
        secureUrl: 'https://images.test/original.jpg',
        width: 800,
        height: 1000,
        bytes: 1000,
        format: 'jpg',
      },
      attributes: complete,
      ...(embedding && { embedding }),
      ...(stats && { stats }),
      ...(deletedAt && { deletedAt }),
    };
  });
  return (await ItemModel.insertMany(docs)).map(({ _id }) => _id.toString());
}
