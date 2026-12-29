import type { Item, ItemAttributes } from '@wearcircle/shared';

const attributes: ItemAttributes = {
  name: 'Navy cotton kurta',
  slot: 'top',
  category: 'kurta',
  colors: [{ name: 'navy', hex: '#1f2a55', share: 1 }],
  pattern: 'solid',
  formality: 3,
  warmth: 2,
  seasons: ['all'],
  occasions: ['festival'],
  styleTags: ['ethnic'],
  description: 'A plain navy kurta in cotton.',
};

let count = 0;

export function readyItem(changes: Partial<ItemAttributes> = {}): Item {
  count += 1;
  const id = count.toString(16).padStart(24, '0');
  return {
    id,
    status: 'ready',
    failureReason: null,
    thumbUrl: `https://res.cloudinary.com/test/${id}/thumb.jpg`,
    thumbSrcSet: `https://res.cloudinary.com/test/${id}/thumb.jpg 400w`,
    imageUrl: `https://res.cloudinary.com/test/${id}/full.jpg`,
    attributes: { ...attributes, ...changes },
    attributesSource: 'ai',
    purchase: null,
    stats: { wearCount: 0, lastWornAt: null },
    createdAt: '2026-12-25T00:00:00.000Z',
    deletedAt: null,
  };
}

export const newItem = (): Item => ({ ...readyItem(), status: 'processing', attributes: null });

export const failedItem = (): Item => ({
  ...newItem(),
  status: 'failed',
  failureReason: 'not_clothing',
});
