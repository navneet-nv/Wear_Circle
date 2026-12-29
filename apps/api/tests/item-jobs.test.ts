import { UnrecoverableError } from 'bullmq';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiError, type AiErrorCode } from '../src/ai/ai-error.ts';
import { FAKE_ANALYSES } from '../src/ai/fake-fixtures.ts';
import { createFakeProvider } from '../src/ai/fake.ts';
import { createOpenAiProvider } from '../src/ai/openai.ts';
import { PROMPT_VERSION } from '../src/ai/prompts/item-analysis.v1.ts';
import { parseEnv } from '../src/config/env.ts';
import { createProcessors } from '../src/jobs/processors.ts';
import { createQueues, type Queues } from '../src/jobs/queues.ts';
import { startWorkers } from '../src/jobs/workers.ts';
import { createLogger } from '../src/lib/logger.ts';
import { ItemModel } from '../src/modules/items/item.model.ts';
import * as itemRepo from '../src/modules/items/item.repo.ts';
import { createCloudinaryStorage } from '../src/storage/cloudinary-storage.ts';
import { validEnv } from './helpers/test-app.ts';
import { useTestDb } from './helpers/test-db.ts';
import { lastChanged, newItem, stored } from './helpers/test-items.ts';
import { useTestRedis } from './helpers/test-redis.ts';

useTestDb();
const { redis, prefix } = useTestRedis();

const env = parseEnv(validEnv);
const logger = createLogger(env);
const deletePhoto = vi.fn(() => Promise.resolve());
const storage = { ...createCloudinaryStorage(env), deletePhoto };
const ai = createFakeProvider({ dimensions: env.EMBEDDING_DIMS });
const analyseImage = vi.spyOn(ai, 'analyseImage');
const embed = vi.spyOn(ai, 'embed');
const add = vi.fn<Queues['add']>();
const waiting = vi.fn<Queues['waiting']>();

const auth = { deleteUser: () => Promise.resolve() };
const processors = createProcessors({
  env,
  ai,
  auth,
  storage,
  queues: { add, waiting },
  logger,
});
const FIRST = { isLastAttempt: false };
const LAST = { isLastAttempt: true };
const MINUTE_MS = 60_000;

const user = new Types.ObjectId().toString();
const analyse = (itemId: string, run = FIRST, force?: boolean) =>
  processors['item-analysis']?.({ userId: user, itemId, ...(force && { force }) }, run);
const embedItem = (itemId: string, run = FIRST) =>
  processors['item-embed']?.({ userId: user, itemId }, run);
const sweep = () => processors['item-sweep']?.({}, LAST);
const embedJob = (itemId: string) => ['item-embed', { userId: user, itemId }] as const;

async function readyItem(): Promise<string> {
  const id = await newItem(user);
  await analyse(id);
  await embedItem(id);
  add.mockClear();
  analyseImage.mockClear();
  embed.mockClear();
  return id;
}

beforeEach(() => {
  add.mockReset().mockResolvedValue();
  waiting.mockReset().mockResolvedValue(0);
  analyseImage.mockClear();
  embed.mockClear();
  deletePhoto.mockClear();
});

describe('item analysis', () => {
  it('stores what the AI saw and queues the embedding', async () => {
    const id = await newItem(user, 'sneakers');
    await analyse(id);

    expect(await stored(id)).toMatchObject({
      status: 'processing',
      attributes: FAKE_ANALYSES.sneakers.attributes,
      attributesSource: 'ai',
      ai: { model: 'fake', promptVersion: PROMPT_VERSION, confidence: 0.95 },
    });
    expect(add).toHaveBeenCalledExactlyOnceWith(...embedJob(id));
    const { imageUrl, endUser } = analyseImage.mock.calls[0]?.[0] ?? {};
    expect(imageUrl).toContain('/c_limit,w_1024,f_jpg,q_80/wearwise/');
    expect(endUser).toBe(user);
  });

  it('says so when the photo does not show clothing', async () => {
    const id = await newItem(user, 'not-clothing');
    await analyse(id);
    expect(await stored(id)).toMatchObject({ status: 'failed', failureReason: 'not_clothing' });
    expect(add).not.toHaveBeenCalled();
  });

  it('asks for a better photo when the AI is only guessing', async () => {
    const id = await newItem(user);
    const data = { ...FAKE_ANALYSES.kurta, confidence: 0.29 };
    analyseImage.mockResolvedValueOnce({ data, model: 'fake', latencyMs: 0 });
    await analyse(id);
    const item = await stored(id);
    expect(item).toMatchObject({ status: 'failed', failureReason: 'unreadable_image' });
    expect(item.attributes).toBeUndefined();
  });

  it('survives an answer that is invalid at first', async () => {
    const says = (text: string) =>
      Response.json({
        object: 'response',
        output: [{ type: 'message', content: [{ type: 'output_text', text, annotations: [] }] }],
      });
    const network = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('photo', { headers: { 'content-type': 'image/jpeg' } }))
      .mockResolvedValueOnce(says('{"isClothing": true'))
      .mockResolvedValueOnce(says(JSON.stringify(FAKE_ANALYSES.trousers)));
    const openAi = createOpenAiProvider({ env, logger, fetch: network });
    const queues = { add, waiting };
    const real = createProcessors({ env, ai: openAi, auth, storage, queues, logger });

    const id = await newItem(user);
    await real['item-analysis']?.({ userId: user, itemId: id }, FIRST);
    expect((await stored(id)).attributes?.category).toBe('trousers');
    expect(network).toHaveBeenCalledTimes(3);
  });

  it('keeps an item processing while another attempt can still save it', async () => {
    const id = await newItem(user);
    analyseImage.mockRejectedValueOnce(new AiError('timeout', 'too slow'));
    await expect(analyse(id)).rejects.toMatchObject({ code: 'timeout' });
    expect((await stored(id)).status).toBe('processing');

    await analyse(id);
    expect((await stored(id)).attributes?.category).toBe('kurta');
  });

  it('marks the item as failed when the last attempt fails', async () => {
    const id = await newItem(user);
    analyseImage.mockRejectedValueOnce(new AiError('unavailable', 'down'));
    await expect(analyse(id, LAST)).rejects.toMatchObject({ code: 'unavailable' });
    expect(await stored(id)).toMatchObject({ status: 'failed', failureReason: 'ai_error' });
  });

  it.each<[AiErrorCode, string]>([
    ['out_of_credit', 'ai_error'],
    ['misconfigured', 'ai_error'],
    ['refused', 'unreadable_image'],
    ['rejected', 'unreadable_image'],
  ])('gives up at once on "%s", because trying again cannot help', async (code, reason) => {
    const id = await newItem(user);
    analyseImage.mockRejectedValueOnce(new AiError(code, 'no'));
    await expect(analyse(id)).rejects.toBeInstanceOf(UnrecoverableError);
    expect(await stored(id)).toMatchObject({ status: 'failed', failureReason: reason });
  });

  it("does nothing for deleted items, finished items and other users' items", async () => {
    const deleted = await newItem(user);
    await itemRepo.softDelete(user, deleted);
    const ready = await readyItem();
    const foreign = await newItem(new Types.ObjectId().toString());
    const before = await Promise.all([deleted, ready, foreign].map(stored));

    for (const id of [deleted, ready, foreign]) await analyse(id, LAST);
    expect(analyseImage).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(await Promise.all([deleted, ready, foreign].map(stored))).toEqual(before);
  });

  it('keeps what the user edited, unless it is told to start over', async () => {
    const id = await readyItem();
    await itemRepo.update(user, id, { attributes: { name: 'My kurta' } });
    // Its forced analysis got lost, and the sweep queued a normal one
    await itemRepo.startAnalysis(user, id, { force: true });

    await analyse(id);
    expect(analyseImage).not.toHaveBeenCalled();
    expect((await stored(id)).attributes?.name).toBe('My kurta');
    // Without this it would say "Analysing" for ever
    expect(add).toHaveBeenCalledExactlyOnceWith(...embedJob(id));

    await analyse(id, FIRST, true);
    expect(await stored(id)).toMatchObject({
      attributesSource: 'ai',
      attributes: { name: 'Navy embroidered kurta' },
    });
  });

  it('cannot lose an edit made while the AI is working, because there can be none', async () => {
    const id = await readyItem();
    await itemRepo.startAnalysis(user, id, { force: true });
    expect(await itemRepo.update(user, id, { attributes: { name: 'My kurta' } })).toBeNull();
  });

  it.each([
    ['the AI is down', new AiError('unavailable', 'down'), 'ai_error'],
    ['the AI refuses', new AiError('refused', 'no'), 'unreadable_image'],
  ])('leaves a good item usable when %s during a re-analysis', async (_case, error, reason) => {
    const id = await readyItem();
    const before = await stored(id);
    await itemRepo.startAnalysis(user, id, { force: false });
    analyseImage.mockRejectedValueOnce(error);
    await expect(analyse(id, LAST)).rejects.toThrow();
    const after = await stored(id);
    expect(after).toMatchObject({ status: 'ready', failureReason: reason });
    expect([after.attributes, after.embedding]).toEqual([before.attributes, before.embedding]);

    // The note goes away with the next success
    await itemRepo.startAnalysis(user, id, { force: false });
    await analyse(id);
    await embedItem(id);
    expect((await stored(id)).failureReason).toBeUndefined();
  });
});

describe('item embedding', () => {
  it('describes the item, stores the vector and makes the item ready', async () => {
    const id = await newItem(user);
    await analyse(id);
    await embedItem(id);
    expect(embed).toHaveBeenCalledExactlyOnceWith(
      [
        'Navy embroidered kurta. kurta. Colours: navy. Pattern: embroidered. ' +
          'Formality: semi-formal / festive. A navy kurta with embroidery around the collar.',
      ],
      'document',
    );
    const item = await stored(id);
    expect(item).toMatchObject({ status: 'ready', embeddingModel: 'embedding-model' });
    expect(item.embedding).toHaveLength(env.EMBEDDING_DIMS);
  });

  it('leaves archived items archived', async () => {
    const id = await readyItem();
    await itemRepo.update(user, id, { archived: true });
    await embedItem(id);
    expect((await stored(id)).status).toBe('archived');
  });

  it('never stores a vector for text that has changed in the meantime', async () => {
    const id = await readyItem();
    const { embedding: before } = await stored(id);
    embed.mockImplementationOnce(async () => {
      await itemRepo.update(user, id, { attributes: { name: 'Something else' } });
      return [Array.from({ length: env.EMBEDDING_DIMS }, () => 1)];
    });
    await expect(embedItem(id)).rejects.toThrow('changed');
    expect((await stored(id)).embedding).toEqual(before);

    await embedItem(id);
    expect(embed.mock.lastCall?.[0][0]).toMatch(/^Something else\./);
    expect((await stored(id)).embedding).not.toEqual(before);
  });

  it('fails a new item for good, but never one that was ready', async () => {
    const fresh = await newItem(user);
    await analyse(fresh);
    const ready = await readyItem();
    for (const id of [fresh, ready]) {
      embed.mockRejectedValueOnce(new AiError('unavailable', 'down'));
      await expect(embedItem(id, LAST)).rejects.toMatchObject({ code: 'unavailable' });
    }
    expect(await stored(fresh)).toMatchObject({ status: 'failed', failureReason: 'ai_error' });
    expect((await stored(ready)).status).toBe('ready');
  });

  it("does nothing for items without attributes, deleted ones and other users' items", async () => {
    const fresh = await newItem(user);
    const deleted = await readyItem();
    await itemRepo.softDelete(user, deleted);
    const foreign = await newItem(new Types.ObjectId().toString());
    for (const id of [fresh, deleted, foreign]) await embedItem(id, LAST);
    expect(embed).not.toHaveBeenCalled();
    expect((await stored(fresh)).status).toBe('processing');
  });
});

describe('sweep', () => {
  it('queues a stuck item once more, and gives up the second time', async () => {
    const id = await newItem(user);
    await lastChanged(id, 11 * MINUTE_MS);
    await sweep();
    expect(add).toHaveBeenCalledExactlyOnceWith(
      'item-analysis',
      { userId: user, itemId: id },
      { jobId: expect.stringContaining(`rescue-${id}-`) as string },
    );

    // It gets another ten minutes before anyone gives up
    await sweep();
    expect((await stored(id)).status).toBe('processing');

    await lastChanged(id, 11 * MINUTE_MS);
    await sweep();
    expect(add).toHaveBeenCalledTimes(1);
    const item = await stored(id);
    expect(item).toMatchObject({ status: 'failed', failureReason: 'ai_error' });
    expect(item.requeuedAt).toBeUndefined();
  });

  it('leaves recent, finished and deleted items alone', async () => {
    await newItem(user);
    const ready = await readyItem();
    const deleted = await newItem(user);
    await itemRepo.softDelete(user, deleted);
    for (const id of [ready, deleted]) await lastChanged(id, 60 * MINUTE_MS);
    await sweep();
    expect(add).not.toHaveBeenCalled();
  });

  it('waits while there is a line, because those items are not lost', async () => {
    const id = await newItem(user);
    await lastChanged(id, 60 * MINUTE_MS);
    waiting.mockResolvedValueOnce(3);
    await sweep();
    expect(add).not.toHaveBeenCalled();
  });
});

describe('final removal', () => {
  const DAY_MS = 24 * 60 * MINUTE_MS;
  const cleanup = (itemId: string, owner = user) =>
    processors['asset-cleanup']?.({ userId: owner, itemId }, FIRST);
  async function deletedItem(daysAgo: number): Promise<string> {
    const id = await newItem(user);
    await itemRepo.softDelete(user, id, new Date(Date.now() - daysAgo * DAY_MS));
    return id;
  }
  const exists = async (id: string) => (await ItemModel.countDocuments({ _id: id })) === 1;

  it('is started by the sweep, only for items whose 7 days are over', async () => {
    const over = await deletedItem(7);
    await deletedItem(6.9);
    await newItem(user);
    await sweep();
    expect(add).toHaveBeenCalledExactlyOnceWith(
      'asset-cleanup',
      { userId: user, itemId: over },
      { jobId: `cleanup-${over}`, removeOnComplete: true, removeOnFail: true },
    );
  });

  it('still happens when the check for stuck items has trouble', async () => {
    await deletedItem(8);
    waiting.mockRejectedValueOnce(new Error('redis hiccup'));
    await expect(sweep()).rejects.toThrow('redis hiccup');
    expect(add).toHaveBeenCalledTimes(1);
  });

  it('removes the photo and the item, and can be repeated', async () => {
    const id = await deletedItem(8);
    const { publicId } = (await stored(id)).image;
    await cleanup(id);
    await cleanup(id);
    expect(deletePhoto).toHaveBeenCalledExactlyOnceWith(publicId);
    expect(await exists(id)).toBe(false);
  });

  it('keeps the item when the photo could not be removed, so it is tried again', async () => {
    const id = await deletedItem(8);
    deletePhoto.mockRejectedValueOnce(new Error('Cloudinary request failed'));
    await expect(cleanup(id)).rejects.toThrow('Cloudinary');
    expect(await exists(id)).toBe(true);
    await cleanup(id);
    expect(await exists(id)).toBe(false);
  });

  it('never touches items that are live, restorable or named with another owner', async () => {
    const live = await newItem(user);
    const recent = await deletedItem(6.9);
    const over = await deletedItem(8);
    await cleanup(live);
    await cleanup(recent);
    await cleanup(over, new Types.ObjectId().toString());
    expect(deletePhoto).not.toHaveBeenCalled();
    expect(await Promise.all([live, recent, over].map(exists))).toEqual([true, true, true]);
  });
});

describe('the whole chain', () => {
  it('takes a new photo to a ready item through the real queues', async () => {
    const queues = createQueues({ connection: redis, logger, prefix });
    const workers = startWorkers({
      connection: redis,
      processors: createProcessors({ env, ai, auth, storage, queues, logger }),
      logger,
      concurrency: 5,
      prefix,
      retryDelayMs: () => 20,
    });
    try {
      const id = await newItem(user, 'saree');
      embed.mockRejectedValueOnce(new AiError('timeout', 'too slow'));
      await queues.add('item-analysis', { userId: user, itemId: id });
      await vi.waitFor(async () => expect((await stored(id)).status).toBe('ready'), 5000);
      expect((await stored(id)).attributes?.category).toBe('saree');
    } finally {
      await Promise.all([workers.close(), queues.close()]);
    }
  });
});
