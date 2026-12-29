import type { Item } from '@wearcircle/shared';
import { ApiError } from '@/lib/api-client';
import { UploadError, type UploadStatus } from '@/lib/upload';

export const MAX_PHOTOS_AT_ONCE = 10;
const MAX_PARALLEL = 3;

/** `analysing` is the last step: the photo has become an item, and the wardrobe shows the rest. */
export type UploadState =
  { step: 'waiting' } | UploadStatus | { step: 'failed'; message: string; canRetry: boolean };

export type Upload = {
  id: string;
  file: File;
  /** A local picture of the chosen file. Only valid while the upload is in the list. */
  previewUrl: string;
  state: UploadState;
};

type UploadQueueConfig = {
  upload: (
    file: File,
    options: { onStatus: (status: UploadStatus) => void; signal: AbortSignal },
  ) => Promise<Item>;
  onAdded: (item: Item) => void;
};

export type UploadQueue = {
  subscribe: (listener: () => void) => () => void;
  getUploads: () => Upload[];
  add: (files: File[]) => void;
  /** Stops the upload if it is running, and takes it off the list. */
  remove: (id: string) => void;
  retry: (id: string) => void;
  clearAdded: () => void;
  /** Stops everything, e.g. because the user signed out. */
  clear: () => void;
};

function toFailure(error: unknown): UploadState {
  if (error instanceof UploadError) {
    return { step: 'failed', message: error.message, canRetry: error.retryable };
  }
  // Even a refusal can change: the user may have made room in a full wardrobe
  const message =
    error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
  return { step: 'failed', message, canRetry: true };
}

/** Uploads photos a few at a time. It lives outside React, so changing page does not stop it. */
export function createUploadQueue({ upload, onAdded }: UploadQueueConfig): UploadQueue {
  let uploads: Upload[] = [];
  const running = new Map<string, AbortController>();
  const listeners = new Set<() => void>();

  function setUploads(next: Upload[]) {
    uploads = next;
    for (const listener of listeners) listener();
  }

  function setState(id: string, state: UploadState) {
    setUploads(uploads.map((entry) => (entry.id === id ? { ...entry, state } : entry)));
  }

  function drop(isDropped: (entry: Upload) => boolean) {
    const dropped = uploads.filter(isDropped);
    if (dropped.length === 0) return;
    for (const { id, previewUrl } of dropped) {
      running.get(id)?.abort();
      URL.revokeObjectURL(previewUrl);
    }
    setUploads(uploads.filter((entry) => !dropped.includes(entry)));
  }

  async function run({ id, file }: Upload) {
    const controller = new AbortController();
    const { signal } = controller;
    running.set(id, controller);
    try {
      const item = await upload(file, { onStatus: (status) => setState(id, status), signal });
      if (!signal.aborted) onAdded(item);
    } catch (error) {
      if (!signal.aborted) setState(id, toFailure(error));
    } finally {
      running.delete(id);
      startNext();
    }
  }

  function startNext() {
    const waiting = uploads.filter(({ id, state }) => state.step === 'waiting' && !running.has(id));
    for (const entry of waiting.slice(0, MAX_PARALLEL - running.size)) void run(entry);
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getUploads: () => uploads,
    add(files) {
      const added = files.map((file): Upload => {
        const previewUrl = URL.createObjectURL(file);
        return { id: crypto.randomUUID(), file, previewUrl, state: { step: 'waiting' } };
      });
      setUploads([...uploads, ...added]);
      startNext();
    },
    remove: (id) => drop((entry) => entry.id === id),
    retry(id) {
      setState(id, { step: 'waiting' });
      startNext();
    },
    clearAdded: () => drop(({ state }) => state.step === 'analysing'),
    clear: () => drop(() => true),
  };
}

export function countUploads(uploads: Upload[]) {
  const added = uploads.filter(({ state }) => state.step === 'analysing').length;
  const failed = uploads.filter(({ state }) => state.step === 'failed').length;
  return { total: uploads.length, added, failed, active: uploads.length - added - failed };
}
