import { createHash } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCloudinaryStorage } from '../src/storage/cloudinary-storage.ts';

const SECRET = 'cloudinary-secret';
const env = {
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: '123',
  CLOUDINARY_API_SECRET: SECRET,
};
const storage = createCloudinaryStorage(env, () => new Date('2026-12-25T00:00:00.000Z'));
const publicId = 'wearwise/dev/users/u1/photo';

afterEach(() => vi.restoreAllMocks());

describe('signUpload', () => {
  it('signs every field that limits the upload', () => {
    const { uploadUrl, fields } = storage.signUpload(publicId);
    expect(uploadUrl).toBe('https://api.cloudinary.com/v1_1/test-cloud/image/upload');

    // Cloudinary's documented rule: sorted key=value pairs plus the secret, hashed with SHA-1
    const { signature, api_key: apiKey, ...signed } = fields;
    expect(apiKey).toBe('123');
    const text = Object.entries(signed)
      .map(([key, value]) => `${key}=${value}`)
      .sort()
      .join('&');
    expect(signature).toBe(createHash('sha1').update(`${text}${SECRET}`).digest('hex'));
    expect(signed).toEqual({
      public_id: publicId,
      timestamp: '1798156800',
      allowed_formats: 'jpg,jpeg,png,webp,heic',
      overwrite: 'false',
      transformation: 'c_limit,fl_force_strip,h_2000,w_2000',
    });
  });

  it('never returns the API secret', () => {
    expect(JSON.stringify(storage.signUpload(publicId))).not.toContain(SECRET);
  });
});

describe('findPhoto', () => {
  const mockResource = () => vi.spyOn(cloudinary.api, 'resource');

  it('returns the details of an existing photo', async () => {
    mockResource().mockResolvedValue({
      public_id: publicId,
      secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/photo.jpg',
      width: 800,
      height: 1000,
      bytes: 1234,
      format: 'jpg',
      created_at: 'ignored',
    });
    expect(await storage.findPhoto(publicId)).toEqual({
      publicId,
      secureUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/photo.jpg',
      width: 800,
      height: 1000,
      bytes: 1234,
      format: 'jpg',
    });
  });

  it('returns null when Cloudinary answers 404', async () => {
    mockResource().mockRejectedValue({ error: { http_code: 404, message: 'not found' } });
    expect(await storage.findPhoto(publicId)).toBeNull();
  });

  it('does not mistake an outage for a missing photo', async () => {
    mockResource().mockRejectedValue({ error: { http_code: 500, message: 'down' } });
    await expect(storage.findPhoto(publicId)).rejects.toThrow('Cloudinary request failed');
  });
});

describe('photoUrl', () => {
  it('always goes through a resizing transformation', () => {
    const base = 'https://res.cloudinary.com/test-cloud/image/upload';
    expect(storage.photoUrl(publicId, 'thumb')).toBe(
      `${base}/c_fill,g_auto,w_400,h_500,f_auto,q_auto/${publicId}`,
    );
    expect(storage.photoUrl(publicId, 'small')).toContain('/c_fill,g_auto,w_200,h_250,');
    expect(storage.photoUrl(publicId, 'large')).toContain('/c_fill,g_auto,w_800,h_1000,');
    expect(storage.photoUrl(publicId, 'full')).toBe(
      `${base}/c_limit,w_1200,f_auto,q_auto/${publicId}`,
    );
  });
});

describe('deletePhoto', () => {
  const mockDestroy = () => vi.spyOn(cloudinary.uploader, 'destroy');

  it('removes the photo together with its cached copies', async () => {
    const destroy = mockDestroy().mockResolvedValue({ result: 'ok' });
    await storage.deletePhoto(publicId);
    expect(destroy.mock.calls[0]).toMatchObject([publicId, { invalidate: true }]);
  });

  it('is content when the photo is already gone', async () => {
    mockDestroy().mockResolvedValue({ result: 'not found' });
    await expect(storage.deletePhoto(publicId)).resolves.toBeUndefined();
  });

  it('fails when Cloudinary did not confirm it', async () => {
    mockDestroy().mockResolvedValueOnce({ result: 'error' });
    await expect(storage.deletePhoto(publicId)).rejects.toThrow();
    mockDestroy().mockRejectedValueOnce({ error: { http_code: 500 } });
    await expect(storage.deletePhoto(publicId)).rejects.toThrow('Cloudinary request failed');
  });
});

describe('deleteFolder', () => {
  const folder = 'wearwise/prod/users/665000000000000000000001';
  const mockDelete = () => vi.spyOn(cloudinary.api, 'delete_resources_by_prefix');

  it('removes everything in the folder of one user, cached copies included', async () => {
    const remove = mockDelete().mockResolvedValue({ deleted: {}, partial: false });
    await storage.deleteFolder(folder);
    // The slash at the end keeps out folders whose name only starts the same
    expect(remove).toHaveBeenCalledExactlyOnceWith(
      `${folder}/`,
      expect.objectContaining({ invalidate: true }),
    );
  });

  it('goes on until nothing is left', async () => {
    const remove = mockDelete()
      .mockResolvedValueOnce({ deleted: {}, partial: true, next_cursor: 'more' })
      .mockResolvedValueOnce({ deleted: {}, partial: false });
    await storage.deleteFolder(folder);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenLastCalledWith(
      `${folder}/`,
      expect.objectContaining({ next_cursor: 'more' }),
    );
  });

  it('reports a failure and an endless answer, so the job is tried again', async () => {
    mockDelete().mockRejectedValueOnce({ error: { http_code: 500 } });
    await expect(storage.deleteFolder(folder)).rejects.toThrow('Cloudinary request failed');
    mockDelete().mockResolvedValue({ deleted: {}, partial: true, next_cursor: 'again' });
    await expect(storage.deleteFolder(folder)).rejects.toThrow('still photos left');
  });

  it.each([
    '',
    '/',
    'wearwise',
    'wearwise/prod',
    'wearwise/prod/users',
    'wearwise/prod/users/',
    `${folder}/`,
    'wearwise/prod/users/66500000000000000000000',
    'wearwise/prod/users/undefined',
    `x${folder}`,
  ])('refuses "%s", which could hold photos of other people', async (other) => {
    const remove = mockDelete();
    await expect(storage.deleteFolder(other)).rejects.toThrow('Refused to delete');
    expect(remove).not.toHaveBeenCalled();
  });
});
