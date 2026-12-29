import { dateInIndia, ItemAttributesSchema } from '@wearcircle/shared';
import { Types } from 'mongoose';
import { ItemModel } from '../../src/modules/items/item.model.ts';
import { RecommendationModel } from '../../src/modules/recommendations/recommendation.model.ts';
import { UserModel } from '../../src/modules/users/user.model.ts';
import { startFullStack } from '../helpers/full-stack.ts';
import { occasion } from '../helpers/outfits.ts';

// What the load tests in load/k6 talk to: the real API with the data of a busy first year. The AI
// answers at once here, so these numbers are about our own code and the database.
const USERS = 100;
const ITEMS = 200;
const ANSWERS = 60;
const DIMENSIONS = 768;

const KINDS = [
  { slot: 'top', category: 'shirt' },
  { slot: 'top', category: 'kurta' },
  { slot: 'bottom', category: 'jeans' },
  { slot: 'bottom', category: 'trousers' },
  { slot: 'footwear', category: 'sneakers' },
  { slot: 'footwear', category: 'loafers' },
  { slot: 'outerwear', category: 'blazer' },
  { slot: 'accessory', category: 'watch' },
] as const;
const COLORS = [
  { name: 'white', hex: '#ffffff', share: 1 },
  { name: 'navy', hex: '#1f2a55', share: 1 },
  { name: 'black', hex: '#111111', share: 1 },
  { name: 'maroon', hex: '#6e1428', share: 1 },
];
const pick = <T>(list: readonly T[], index: number) => list[index % list.length] as T;
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

function item(userId: Types.ObjectId, index: number) {
  const _id = new Types.ObjectId();
  const attributes = ItemAttributesSchema.parse({
    ...pick(KINDS, index),
    name: `Piece number ${index}`,
    colors: [pick(COLORS, index)],
    pattern: 'solid',
    formality: 2 + (index % 3),
    warmth: 2,
    seasons: ['all'],
    occasions: ['party', 'office'],
    styleTags: ['classic', 'cotton'],
    description: 'A piece of clothing with a description of the usual length, in one sentence.',
  });
  const image = {
    publicId: `wearwise/dev/users/${String(userId)}/${String(_id)}`,
    secureUrl: 'https://images.test/original.jpg',
    width: 1200,
    height: 1500,
    bytes: 300_000,
    format: 'jpg',
  };
  const embedding = Array.from({ length: DIMENSIONS }, (_, place) => Math.sin(index + place));
  return { _id, userId, status: 'ready' as const, image, attributes, embedding };
}

function answer(userId: Types.ObjectId, items: { _id: Types.ObjectId }[], index: number) {
  const outfits = [0, 1, 2].map((offset) => ({
    itemIds: [0, 2, 4, 6].map((kind) => pick(items, 8 * (index + offset) + kind)._id),
    template: 'separates' as const,
    title: 'Easy evening layers',
    reason: 'The shirt and the trousers keep it neat, and the loafers dress it up a little.',
    score: 80,
    scoreBreakdown: {
      formality: 25,
      color: 16,
      occasion: 12,
      similarity: 12,
      season: 8,
      freshness: 4,
      feedback: 3,
    },
  }));
  return {
    userId,
    input: { text: `Party number ${index}`, date: new Date(dateInIndia(daysAgo(index))) },
    occasion: occasion(),
    outfits,
    engine: {
      mode: 'llm' as const,
      occasionSource: 'llm' as const,
      promptVersion: 'load',
      latencyMs: 3000,
    },
    createdAt: daysAgo(index),
  };
}

/** Users load-0 to load-99, each with a wardrobe and a history. */
async function seed(): Promise<void> {
  for (let number = 0; number < USERS; number++) {
    const user = await UserModel.create({ clerkUserId: `load-${number}`, name: `Load ${number}` });
    const items = Array.from({ length: ITEMS }, (_, index) => item(user._id, index));
    await ItemModel.insertMany(items);
    const answers = Array.from({ length: ANSWERS }, (_, index) => answer(user._id, items, index));
    await RecommendationModel.insertMany(answers);
  }
}

await startFullStack({ name: 'wearcircle-load', port: 4200, withoutAddressLimit: true, seed });
