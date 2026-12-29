import {
  ItemAttributesSchema,
  ListItemsQuerySchema,
  type ItemAttributes,
  type UpdateItem,
} from '@wearcircle/shared';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { ItemModel } from '../src/modules/items/item.model.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { useTestDb } from './helpers/test-db.ts';

useTestDb();

const userA = new Types.ObjectId().toString();
const userB = new Types.ObjectId().toString();
const DAY_MS = 24 * 60 * 60 * 1000;

const kurta = ItemAttributesSchema.parse({
  name: 'Navy embroidered kurta',
  slot: 'top',
  category: 'kurta',
  colors: [{ name: 'navy blue', hex: '#1a2b4c', share: 1 }],
  pattern: 'embroidered',
  material: 'cotton',
  formality: 4,
  warmth: 2,
  seasons: ['all'],
  occasions: ['wedding'],
  styleTags: ['traditional'],
  description: 'A navy kurta with embroidery on the collar.',
});
const ai = { model: 'fake', promptVersion: 'v1', confidence: 0.9, analysedAt: new Date() };

let photoNumber = 0;
async function newItem(userId: string): Promise<string> {
  photoNumber += 1;
  const image = {
    publicId: `wearwise/test/users/${userId}/${photoNumber}`,
    secureUrl: 'https://images.test/original.jpg',
    width: 800,
    height: 1000,
    bytes: 1000,
    format: 'jpg',
  };
  return (await itemRepo.create(userId, { image }))._id.toString();
}

/** An analysed item, as it looks once the worker has finished with it. */
async function readyItem(userId: string, change: Partial<ItemAttributes> = {}): Promise<string> {
  const id = await newItem(userId);
  await itemRepo.setAnalysis(userId, id, { attributes: { ...kurta, ...change }, ai });
  await ItemModel.updateOne({ _id: id }, { status: 'ready' });
  return id;
}

async function listIds(userId: string, query: object = {}): Promise<string[]> {
  const { items } = await itemRepo.list(userId, ListItemsQuerySchema.parse(query));
  return items.map((item) => item._id.toString());
}

describe('create', () => {
  it('starts as processing, without attributes', async () => {
    const id = await newItem(userA);
    const item = await itemRepo.findById(userA, id);
    expect(item).toMatchObject({
      status: 'processing',
      attributesSource: 'ai',
      stats: { wearCount: 0 },
    });
    expect(item?.attributes).toBeUndefined();
  });

  it('refuses to register the same photo twice', async () => {
    const id = await newItem(userA);
    const image = (await itemRepo.findById(userA, id))?.image;
    if (!image) throw new Error('the item was not created');
    await expect(itemRepo.create(userB, { image })).rejects.toMatchObject({ code: 11_000 });
  });
});

describe('user isolation', () => {
  it("gives user B no way to reach user A's item", async () => {
    const id = await readyItem(userA);
    const before = await itemRepo.findById(userA, id);

    expect(await itemRepo.findById(userB, id)).toBeNull();
    expect(await listIds(userB)).toEqual([]);
    expect(await itemRepo.update(userB, id, { attributes: { name: 'Stolen' } })).toBeNull();
    expect(await itemRepo.setAnalysis(userB, id, { attributes: kurta, ai })).toBeNull();
    expect(await itemRepo.softDelete(userB, id)).toBe(false);
    expect(await itemRepo.findById(userA, id)).toEqual(before);

    await itemRepo.softDelete(userA, id);
    expect(await itemRepo.listDeleted(userB)).toEqual([]);
    expect(await itemRepo.restore(userB, id)).toBeNull();
    expect(await itemRepo.listDeleted(userA)).toHaveLength(1);
  });
});

describe('list', () => {
  it('pages through 50 items without repeats or gaps, even with equal timestamps', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) ids.push(await newItem(userA));
    await newItem(userB);
    // Blocks of 10 share a timestamp, so page borders of 7 fall inside them
    const start = Date.parse('2026-12-25T10:00:00.000Z');
    // The raw driver, because mongoose rightly refuses to change createdAt
    await ItemModel.collection.bulkWrite(
      ids.map((id, i) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(id) },
          update: { $set: { createdAt: new Date(start + Math.floor(i / 10)) } },
        },
      })),
    );

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const query = ListItemsQuerySchema.parse({ limit: 7, ...(cursor && { cursor }) });
      const page = await itemRepo.list(userA, query);
      seen.push(...page.items.map((item) => item._id.toString()));
      cursor = page.nextCursor;
      pages += 1;
    } while (cursor && pages < 20);

    expect(pages).toBe(8);
    expect(seen).toEqual(ids.toReversed());
  });

  it('has no next page when the last page is exactly full', async () => {
    await newItem(userA);
    await newItem(userA);
    const page = await itemRepo.list(userA, ListItemsQuerySchema.parse({ limit: 2 }));
    expect(page.items).toHaveLength(2);
    expect(page.nextCursor).toBeNull();
  });

  it('filters by attributes and searches text', async () => {
    const top = await readyItem(userA);
    const jacket = await readyItem(userA, {
      name: 'Festive layer (maroon)',
      slot: 'outerwear',
      category: 'nehru_jacket',
      colors: [{ name: 'maroon', hex: '#800000', share: 1 }],
      occasions: ['festival'],
      styleTags: ['festive'],
      description: 'Multicoloured buttons.',
    });

    expect(await listIds(userA, { slot: 'top' })).toEqual([top]);
    expect(await listIds(userA, { category: 'nehru_jacket' })).toEqual([jacket]);
    expect(await listIds(userA, { occasion: 'festival' })).toEqual([jacket]);
    expect(await listIds(userA, { color: 'Blue' })).toEqual([top]);
    expect(await listIds(userA, { color: 'lue' })).toEqual([]);
    expect(await listIds(userA, { q: 'nehru jacket' })).toEqual([jacket]);
    expect(await listIds(userA, { q: 'EMBROIDER' })).toEqual([top]);
    expect(await listIds(userA, { q: '(maroon)' })).toEqual([jacket]);
    expect(await listIds(userA, { q: '.*' })).toEqual([]);
    expect(await listIds(userA, { slot: 'top', q: 'jacket' })).toEqual([]);
  });

  it('combines a text search with a cursor', async () => {
    const older = await readyItem(userA);
    await readyItem(userA, { name: 'Shirt', category: 'shirt', description: 'Plain.' });
    const newer = await readyItem(userA);
    const query = { q: 'kurta', limit: 1 };
    const first = await itemRepo.list(userA, ListItemsQuerySchema.parse(query));
    expect(first.items[0]?._id.toString()).toBe(newer);
    expect(await listIds(userA, { ...query, cursor: first.nextCursor })).toEqual([older]);
  });

  it('never loads embeddings', async () => {
    const id = await readyItem(userA);
    await ItemModel.updateOne({ _id: id }, { embedding: [0.1, 0.2] });
    const { items } = await itemRepo.list(userA, ListItemsQuerySchema.parse({}));
    expect(items[0]).not.toHaveProperty('embedding');
    expect(await itemRepo.findById(userA, id)).not.toHaveProperty('embedding');
  });
});

describe('update', () => {
  it('changes only what was sent and marks the item as user-edited', async () => {
    const id = await readyItem(userA);
    const patch: UpdateItem = {
      attributes: { name: 'My kurta', material: null },
      purchase: { priceInr: 1499, date: '2026-12-01' },
    };
    const item = await itemRepo.update(userA, id, patch);
    expect(item).toMatchObject({
      attributesSource: 'user_edited',
      attributes: { name: 'My kurta', category: 'kurta', formality: 4 },
      purchase: { priceInr: 1499, date: new Date('2026-12-01T00:00:00.000Z') },
    });
    expect(item?.attributes).not.toHaveProperty('material');

    const cleared = await itemRepo.update(userA, id, { purchase: { priceInr: null } });
    expect(cleared?.purchase).toEqual({ date: new Date('2026-12-01T00:00:00.000Z') });
  });

  it('does not count purchase info as an edit of the AI attributes', async () => {
    const id = await readyItem(userA);
    const item = await itemRepo.update(userA, id, { purchase: { store: 'Fabindia' } });
    expect(item?.attributesSource).toBe('ai');
  });

  it('refuses a partial edit before the photo is analysed', async () => {
    const id = await newItem(userA);
    expect(await itemRepo.update(userA, id, { attributes: { name: 'Early' } })).toBeNull();
    expect((await itemRepo.findById(userA, id))?.attributes).toBeUndefined();
  });

  it('archives and brings back', async () => {
    const id = await readyItem(userA);
    await itemRepo.update(userA, id, { archived: true });
    expect(await listIds(userA)).toEqual([]);
    expect(await listIds(userA, { status: 'archived' })).toEqual([id]);

    await itemRepo.update(userA, id, { archived: false });
    expect(await listIds(userA)).toEqual([id]);
  });

  it('cannot turn an unfinished item into a ready one by unarchiving it', async () => {
    const id = await newItem(userA);
    expect(await itemRepo.update(userA, id, { archived: false })).toBeNull();
    expect((await itemRepo.findById(userA, id))?.status).toBe('processing');
  });
});

describe('setAnalysis', () => {
  it('never overwrites user edits unless told to', async () => {
    const id = await readyItem(userA);
    await itemRepo.update(userA, id, { attributes: { name: 'My name for it' } });

    expect(await itemRepo.setAnalysis(userA, id, { attributes: kurta, ai })).toBeNull();
    expect((await itemRepo.findById(userA, id))?.attributes?.name).toBe('My name for it');

    const forced = await itemRepo.setAnalysis(
      userA,
      id,
      { attributes: kurta, ai },
      { overwriteUserEdits: true },
    );
    expect(forced).toMatchObject({ attributesSource: 'ai', attributes: { name: kurta.name } });
  });
});

describe('soft delete', () => {
  it('hides the item from every normal read and write', async () => {
    const id = await readyItem(userA);
    expect(await itemRepo.softDelete(userA, id)).toBe(true);

    expect(await itemRepo.findById(userA, id)).toBeNull();
    expect(await listIds(userA)).toEqual([]);
    expect(await listIds(userA, { status: 'ready' })).toEqual([]);
    expect(await itemRepo.update(userA, id, { attributes: { name: 'Ghost' } })).toBeNull();
    expect(await itemRepo.setAnalysis(userA, id, { attributes: kurta, ai })).toBeNull();
    expect(await itemRepo.softDelete(userA, id)).toBe(false);
  });

  it('lists recently deleted items, latest first, and restores one unchanged', async () => {
    const first = await readyItem(userA);
    const second = await readyItem(userA);
    await itemRepo.update(userA, first, { archived: true });
    await readyItem(userA);
    const now = new Date();
    await itemRepo.softDelete(userA, first, new Date(now.getTime() - DAY_MS));
    await itemRepo.softDelete(userA, second, now);

    const deleted = await itemRepo.listDeleted(userA, now);
    expect(deleted.map((item) => item._id.toString())).toEqual([second, first]);

    const restored = await itemRepo.restore(userA, first, now);
    expect(restored).toMatchObject({ status: 'archived', attributes: { name: kurta.name } });
    expect(restored).not.toHaveProperty('deletedAt');
    expect(await itemRepo.listDeleted(userA, now)).toHaveLength(1);
  });

  it('allows recovery just before 7 days and not at 7 days', async () => {
    const id = await readyItem(userA);
    const deletedAt = new Date('2026-12-01T00:00:00.000Z');
    await itemRepo.softDelete(userA, id, deletedAt);
    const deadline = new Date(deletedAt.getTime() + 7 * DAY_MS);

    expect(await itemRepo.listDeleted(userA, deadline)).toEqual([]);
    expect(await itemRepo.restore(userA, id, deadline)).toBeNull();
    expect(await itemRepo.restore(userA, id, new Date(deadline.getTime() - 1))).not.toBeNull();
  });
});

describe('indexes', () => {
  it('creates the planned indexes', async () => {
    const keys = (await ItemModel.collection.indexes()).map((index) => index.key as object);
    expect(keys).toEqual(
      expect.arrayContaining([
        { userId: 1, status: 1, 'attributes.slot': 1 },
        { userId: 1, createdAt: -1 },
        { 'image.publicId': 1 },
        { updatedAt: 1 },
        { deletedAt: 1 },
      ]),
    );
  });
});
