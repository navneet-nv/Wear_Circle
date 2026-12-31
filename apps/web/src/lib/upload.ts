import {
  ItemSchema,
  MAX_PHOTO_BYTES,
  UploadSignatureSchema,
  type Item,
  type UploadSignature,
} from '@wearcircle/shared';
import { ApiError, type ApiClient } from './api-client';
import { compressPhoto } from './compress-photo';

export type UploadStatus =
  | { step: 'compressing' }
  | { step: 'uploading'; percent: number }
  | { step: 'saving' }
  | { step: 'analysing' };

/** `message` is safe to show. `retryable` says whether trying the same photo again can help. */
export class UploadError extends Error {
  override name = 'UploadError';
  readonly retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

const RETRY_DELAYS_MS = [1000, 3000];
const UPLOAD_TIMEOUT_MS = 120_000;

function isTemporary(error: unknown): boolean {
  if (error instanceof UploadError) return error.retryable;
  if (!(error instanceof ApiError)) return false;
  const stillRunning = error.problem?.type.endsWith(':request-in-progress') ?? false;
  return error.status === 0 || error.status >= 500 || stillRunning;
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason as Error);
      },
      { once: true },
    );
  });
}

async function withRetries<T>(
  attempt: () => Promise<T>,
  delays: number[],
  signal: AbortSignal | undefined,
): Promise<T> {
  for (const delay of delays) {
    try {
      return await attempt();
    } catch (error) {
      if (signal?.aborted || !isTemporary(error)) throw error;
      await wait(delay, signal);
    }
  }
  return attempt();
}

/** fetch cannot report upload progress, so this is the one place that uses XMLHttpRequest. */
function sendPhoto(
  photo: Blob,
  { uploadUrl, fields }: UploadSignature,
  onProgress: (percent: number) => void,
  signal: AbortSignal | undefined,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append('file', photo);

    const request = new XMLHttpRequest();
    const cancel = () => request.abort();
    const lost = () =>
      reject(new UploadError('The connection dropped while uploading. Please try again.', true));

    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else if (request.status >= 500) lost();
      else if (request.status === 400) {
        reject(new UploadError('This photo could not be used. Try a JPG or PNG photo.', false));
      } else {
        // Wrong keys or a used-up plan: another photo would not help
        reject(
          new UploadError('We cannot store photos right now. Your photo is fine. Try later.', true),
        );
      }
    });
    request.addEventListener('error', lost);
    request.addEventListener('timeout', lost);
    request.addEventListener('abort', () => reject(signal?.reason as Error));
    request.addEventListener('loadend', () => signal?.removeEventListener('abort', cancel));
    signal?.addEventListener('abort', cancel, { once: true });

    request.open('POST', uploadUrl);
    request.timeout = UPLOAD_TIMEOUT_MS;
    request.send(form);
  });
}

type UploadOptions = {
  api: ApiClient;
  onStatus: (status: UploadStatus) => void;
  signal?: AbortSignal;
  retryDelaysMs?: number[];
};

/** Takes one photo from the phone to a wardrobe item. The photo itself never touches our API. */
export async function uploadPhoto(file: File, options: UploadOptions): Promise<Item> {
  const { api, onStatus, signal, retryDelaysMs = RETRY_DELAYS_MS } = options;
  const withSignal = signal ? { signal } : {};

  onStatus({ step: 'compressing' });
  const photo = await compressPhoto(file, signal);
  if (!photo) throw new UploadError('This file is not a photo we can read.', false);
  if (photo.size > MAX_PHOTO_BYTES) {
    throw new UploadError('This photo is larger than 10 MB. Please choose a smaller one.', false);
  }

  const signature = await withRetries(
    () =>
      api.request('/uploads/signature', {
        method: 'POST',
        body: {},
        schema: UploadSignatureSchema,
        ...withSignal,
      }),
    retryDelaysMs,
    signal,
  );

  onStatus({ step: 'uploading', percent: 0 });
  // Repeating is safe: the signature is for one photo ID and never overwrites it
  await withRetries(
    () =>
      sendPhoto(photo, signature, (percent) => onStatus({ step: 'uploading', percent }), signal),
    retryDelaysMs,
    signal,
  );

  onStatus({ step: 'saving' });
  const idempotencyKey = crypto.randomUUID();
  const item = await withRetries(
    () =>
      api.request('/items', {
        method: 'POST',
        body: { publicId: signature.publicId },
        schema: ItemSchema,
        idempotencyKey,
        ...withSignal,
      }),
    retryDelaysMs,
    signal,
  );

  onStatus({ step: 'analysing' });
  return item;
}
