import { randomUUID } from 'node:crypto';
import type { FAKE_ANALYSES } from '../../src/ai/fake-fixtures.ts';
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
