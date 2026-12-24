import type { Item, Purchase } from '@wearwise/shared';
import type { PhotoStorage } from '../../storage/photo-storage.ts';
import type { ItemDoc } from './item.model.ts';

function toPurchase(purchase: NonNullable<ItemDoc['purchase']>): Purchase {
  const { date, priceInr, store } = purchase;
  return {
    ...(date && { date: date.toISOString().slice(0, 10) }),
    ...(priceInr !== undefined && { priceInr }),
    ...(store && { store }),
  };
}

/** The public shape of an item. Leaves out the original photo URL and internal AI details. */
export function toItem(doc: ItemDoc, storage: Pick<PhotoStorage, 'photoUrl'>): Item {
  return {
    id: doc._id.toString(),
    status: doc.status,
    failureReason: doc.failureReason ?? null,
    thumbUrl: storage.photoUrl(doc.image.publicId, 'thumb'),
    imageUrl: storage.photoUrl(doc.image.publicId, 'full'),
    attributes: doc.attributes ?? null,
    attributesSource: doc.attributesSource,
    purchase: doc.purchase ? toPurchase(doc.purchase) : null,
    stats: {
      wearCount: doc.stats.wearCount,
      lastWornAt: doc.stats.lastWornAt?.toISOString() ?? null,
    },
    createdAt: doc.createdAt.toISOString(),
    deletedAt: doc.deletedAt?.toISOString() ?? null,
  };
}
