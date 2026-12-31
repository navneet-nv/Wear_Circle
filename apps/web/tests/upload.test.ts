import type { Item } from '@wearcircle/shared';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../src/lib/api-client';
import { UploadError, uploadPhoto, type UploadStatus } from '../src/lib/upload';
import { API_URL, problem } from './helpers/fixtures';
import { server } from './helpers/server';

const compress = vi.hoisted(() => vi.fn<(file: File) => Promise<Blob>>());
vi.mock('browser-image-compression', () => ({ default: compress }));

const CLOUDINARY = 'https://api.cloudinary.com/v1_1/test/image/upload';
// Browsers ask permission before a cross-site upload that reports progress
const CORS = { 'Access-Control-Allow-Origin': '*' };
const uploaded = () => HttpResponse.json({ public_id: publicId }, { headers: CORS });
const publicId = 'wearwise/dev/users/u1/photo-1';
const item: Item = {
  id: '665000000000000000000009',
  status: 'processing',
  failureReason: null,
  thumbUrl: 'https://res.cloudinary.com/test/t.jpg',
  thumbSrcSet: 'https://res.cloudinary.com/test/t.jpg 400w',
  imageUrl: 'https://res.cloudinary.com/test/i.jpg',
  attributes: null,
  attributesSource: 'ai',
  purchase: null,
  stats: { wearCount: 0, lastWornAt: null },
  createdAt: '2026-12-25T00:00:00.000Z',
  deletedAt: null,
};
const jpg = new File(['original'], 'kurta.jpg', { type: 'image/jpeg' });

let itemRequests: { key: string | null; body: unknown }[] = [];
/** The raw multipart bodies that reached Cloudinary. */
let uploads: string[] = [];

beforeEach(() => {
  itemRequests = [];
  uploads = [];
  compress.mockReset().mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }));
  server.use(
    http.post(`${API_URL}/uploads/signature`, () =>
      HttpResponse.json({
        uploadUrl: CLOUDINARY,
        publicId,
        fields: { public_id: publicId, signature: 'sig', api_key: '123' },
      }),
    ),
    http.options(CLOUDINARY, () => new HttpResponse(null, { status: 204, headers: CORS })),
    http.post(CLOUDINARY, async ({ request }) => {
      uploads.push(await request.text());
      return uploaded();
    }),
    http.post(`${API_URL}/items`, async ({ request }) => {
      itemRequests.push({
        key: request.headers.get('idempotency-key'),
        body: await request.json(),
      });
      return HttpResponse.json(item, { status: 202 });
    }),
  );
});
afterEach(() => vi.restoreAllMocks());

function upload(file: File, signal?: AbortSignal) {
  const statuses: UploadStatus[] = [];
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  const result = uploadPhoto(file, {
    api,
    onStatus: (status) => statuses.push(status),
    retryDelaysMs: [1, 1],
    ...(signal && { signal }),
  });
  return { result, steps: () => [...new Set(statuses.map((status) => status.step))] };
}

describe('uploadPhoto', () => {
  it('compresses, uploads to Cloudinary, saves the item and reports each step', async () => {
    const { result, steps } = upload(jpg);
    expect(await result).toEqual(item);
    expect(steps()).toEqual(['compressing', 'uploading', 'saving', 'analysing']);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatch(/name="signature"\s+sig\s/);
    expect(uploads[0]).toMatch(/name="file"[\s\S]*small/);
    expect(uploads[0]).not.toContain('original');
    expect(itemRequests).toEqual([
      { key: expect.stringMatching(/^[0-9a-f-]{36}$/) as string, body: { publicId } },
    ]);
  });

  it('retries a dropped upload twice', async () => {
    let calls = 0;
    server.use(
      http.post(CLOUDINARY, () => {
        calls += 1;
        return calls < 3 ? HttpResponse.error() : uploaded();
      }),
    );
    await upload(jpg).result;
    expect(calls).toBe(3);
  });

  it('gives up after that, with a message that can be shown', async () => {
    server.use(http.post(CLOUDINARY, () => HttpResponse.error()));
    await expect(upload(jpg).result).rejects.toMatchObject({
      name: 'UploadError',
      retryable: true,
      message: expect.stringContaining('connection dropped') as string,
    });
    expect(itemRequests).toEqual([]);
  });

  it('says that the photo is the problem only when it is', async () => {
    const refuse = (status: number) =>
      server.use(http.post(CLOUDINARY, () => new HttpResponse(null, { status, headers: CORS })));
    refuse(400);
    await expect(upload(jpg).result).rejects.toMatchObject({
      retryable: false,
      message: expect.stringContaining('could not be used') as string,
    });
    // Wrong keys in our settings, or a used-up plan
    for (const status of [401, 403, 420]) {
      refuse(status);
      await expect(upload(jpg).result).rejects.toMatchObject({
        retryable: true,
        message: expect.stringContaining('Your photo is fine') as string,
      });
    }
    expect(itemRequests).toEqual([]);
  });

  it('repeats a failed save with the same key, so it makes one item', async () => {
    server.use(
      http.post(
        `${API_URL}/items`,
        ({ request }) => {
          itemRequests.push({ key: request.headers.get('idempotency-key'), body: null });
          return HttpResponse.json(problem(503, 'Busy.'), { status: 503 });
        },
        { once: true },
      ),
    );
    await upload(jpg).result;
    expect(itemRequests).toHaveLength(2);
    expect(itemRequests[1]?.key).toBe(itemRequests[0]?.key);
  });

  it('does not retry a refusal', async () => {
    let calls = 0;
    server.use(
      http.post(`${API_URL}/uploads/signature`, () => {
        calls += 1;
        return HttpResponse.json(problem(429, 'You have used all 60 for today.'), { status: 429 });
      }),
    );
    await expect(upload(jpg).result).rejects.toThrow('You have used all 60 for today.');
    expect(calls).toBe(1);
  });

  it('uploads the original when the browser cannot open a HEIC photo', async () => {
    compress.mockRejectedValue(new Error('unsupported'));
    // Android pickers sometimes give no type at all
    await upload(new File(['heic-bytes'], 'IMG_1.HEIC', { type: '' })).result;
    expect(uploads[0]).toContain('heic-bytes');
  });

  it.each([
    ['a file that is not a photo', new File(['x'], 'notes.pdf', { type: 'application/pdf' })],
    ['a broken photo', new File(['x'], 'broken.jpg', { type: 'image/jpeg' })],
  ])('explains %s and uploads nothing', async (_label, file) => {
    compress.mockRejectedValue(new Error('cannot decode'));
    await expect(upload(file).result).rejects.toThrow(UploadError);
    expect(uploads).toHaveLength(0);
  });

  it('refuses a photo that is still over 10 MB', async () => {
    compress.mockResolvedValue({ size: 11 * 1024 * 1024 } as Blob);
    await expect(upload(jpg).result).rejects.toThrow('larger than 10 MB');
  });

  it('stops when cancelled and never saves an item', async () => {
    server.use(
      http.post(CLOUDINARY, async () => {
        await delay(5000);
        return uploaded();
      }),
    );
    const controller = new AbortController();
    const { result, steps } = upload(jpg, controller.signal);
    await vi.waitFor(() => expect(steps()).toContain('uploading'));
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(itemRequests).toEqual([]);
  });
});
