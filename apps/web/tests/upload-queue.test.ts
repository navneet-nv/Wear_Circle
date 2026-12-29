import type { Item } from '@wearcircle/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { countUploads, createUploadQueue } from '../src/features/wardrobe/upload-queue';
import { ApiError } from '../src/lib/api-client';
import { UploadError, type UploadStatus } from '../src/lib/upload';
import { newItem } from './helpers/items';

type Running = {
  name: string;
  signal: AbortSignal;
  onStatus: (status: UploadStatus) => void;
  finish: () => Item;
  fail: (error: Error) => void;
};

let running: Running[];
const onAdded = vi.fn<(item: Item) => void>();
const revoke = vi.fn();

/** Works like the real upload, but the test decides when each one ends. */
const upload = (
  file: File,
  { onStatus, signal }: { onStatus: (status: UploadStatus) => void; signal: AbortSignal },
) =>
  new Promise<Item>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error));
    const finish = () => {
      const item = newItem();
      onStatus({ step: 'analysing' });
      resolve(item);
      return item;
    };
    running.push({ name: file.name, signal, onStatus, finish, fail: reject });
  });

const files = (count: number) =>
  Array.from({ length: count }, (_, index) => new File(['x'], `${index + 1}.jpg`));
const started = () => running.map(({ name }) => name);
const nth = (index: number): Running => {
  const entry = running[index];
  if (!entry) throw new Error(`upload ${index} has not started`);
  return entry;
};

beforeEach(() => {
  running = [];
  onAdded.mockReset();
  revoke.mockReset();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: (file: File) => file.name, revokeObjectURL: revoke }),
  );
});

function queueWith(count: number) {
  const queue = createUploadQueue({ upload, onAdded });
  queue.add(files(count));
  const idOf = (name: string) => {
    const entry = queue.getUploads().find(({ file }) => file.name === name);
    if (!entry) throw new Error(`${name} is not in the list`);
    return entry.id;
  };
  const stateOf = (name: string) =>
    queue.getUploads().find(({ file }) => file.name === name)?.state;
  return { queue, idOf, stateOf };
}

describe('createUploadQueue', () => {
  it('uploads three at a time and starts the next when one ends', async () => {
    const { queue } = queueWith(5);
    expect(started()).toEqual(['1.jpg', '2.jpg', '3.jpg']);

    const item = nth(1).finish();
    await vi.waitFor(() => expect(started()).toEqual(['1.jpg', '2.jpg', '3.jpg', '4.jpg']));
    expect(onAdded).toHaveBeenCalledExactlyOnceWith(item);

    nth(0).fail(new UploadError('No.', false));
    await vi.waitFor(() => expect(started()).toHaveLength(5));
    expect(countUploads(queue.getUploads())).toEqual({ total: 5, added: 1, failed: 1, active: 3 });
  });

  it('reports progress to whoever is listening', () => {
    const { queue, stateOf } = queueWith(1);
    const listener = vi.fn();
    const stop = queue.subscribe(listener);
    nth(0).onStatus({ step: 'uploading', percent: 40 });
    expect(stateOf('1.jpg')).toEqual({ step: 'uploading', percent: 40 });
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    nth(0).onStatus({ step: 'saving' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('cancels a running upload, adds nothing and gives its place to the next', async () => {
    const { queue, idOf } = queueWith(4);
    queue.remove(idOf('2.jpg'));
    expect(nth(1).signal.aborted).toBe(true);
    await vi.waitFor(() => expect(started()).toEqual(['1.jpg', '2.jpg', '3.jpg', '4.jpg']));
    expect(queue.getUploads().map(({ file }) => file.name)).toEqual(['1.jpg', '3.jpg', '4.jpg']);
    expect(onAdded).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledExactlyOnceWith('2.jpg');
  });

  it('never starts a photo that was cancelled while waiting', async () => {
    const { queue, idOf } = queueWith(5);
    queue.remove(idOf('4.jpg'));
    nth(0).finish();
    await vi.waitFor(() => expect(started()).toEqual(['1.jpg', '2.jpg', '3.jpg', '5.jpg']));
  });

  it.each([
    ['a photo that cannot work', new UploadError('Not a photo.', false), 'Not a photo.', false],
    ['a lost connection', new UploadError('Dropped.', true), 'Dropped.', true],
    ['a refusal by the API', new ApiError('Wardrobe full.', 409), 'Wardrobe full.', true],
    ['anything else', new Error('secret internals'), /Something went wrong/, true],
  ])('explains %s', async (_label, error, message, canRetry) => {
    const { stateOf } = queueWith(1);
    nth(0).fail(error);
    await vi.waitFor(() =>
      expect(stateOf('1.jpg')).toEqual({
        step: 'failed',
        message: expect.stringMatching(message) as string,
        canRetry,
      }),
    );
  });

  it('tries a failed photo again', async () => {
    const { queue, idOf, stateOf } = queueWith(1);
    nth(0).fail(new UploadError('Dropped.', true));
    await vi.waitFor(() => expect(stateOf('1.jpg')?.step).toBe('failed'));
    queue.retry(idOf('1.jpg'));
    expect(started()).toEqual(['1.jpg', '1.jpg']);
    nth(1).finish();
    await vi.waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    queue.clearAdded();
    expect(queue.getUploads()).toEqual([]);
  });

  it('stops everything when cleared, even an upload that ends at that moment', async () => {
    const { queue } = queueWith(5);
    nth(0).finish();
    queue.clear();
    await new Promise((resolve) => setTimeout(resolve));
    expect(queue.getUploads()).toEqual([]);
    expect(started()).toHaveLength(3);
    expect(running.every(({ signal }) => signal.aborted)).toBe(true);
    expect(onAdded).not.toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledTimes(5);
  });
});
