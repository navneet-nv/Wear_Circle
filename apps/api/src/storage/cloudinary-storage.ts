import { PHOTO_FORMATS } from '@wearwise/shared';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import type { Env } from '../config/env.ts';
import type { PhotoSize, PhotoStorage } from './photo-storage.ts';

const REQUEST_TIMEOUT_MS = 8000;

// Applied before storing: caps the size and removes the metadata (including the GPS position),
// which Cloudinary would otherwise keep
const STORED_AS = 'c_limit,fl_force_strip,h_2000,w_2000';

const DELIVERED_AS: Record<PhotoSize, string> = {
  thumb: 'c_fill,g_auto,w_400,h_500,f_auto,q_auto',
  full: 'c_limit,w_1200,f_auto,q_auto',
  analysis: 'c_limit,w_1024,f_jpg,q_80',
};

const ResourceSchema = z.object({
  public_id: z.string(),
  secure_url: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
  format: z.string(),
});

const NotFoundSchema = z.object({ error: z.object({ http_code: z.literal(404) }) });

type CloudinaryEnv = Pick<
  Env,
  'CLOUDINARY_CLOUD_NAME' | 'CLOUDINARY_API_KEY' | 'CLOUDINARY_API_SECRET'
>;

export function createCloudinaryStorage(
  env: CloudinaryEnv,
  now: () => Date = () => new Date(),
): PhotoStorage {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;

  return {
    signUpload(publicId) {
      const signed = {
        allowed_formats: PHOTO_FORMATS.join(','),
        // A reused signature must not be able to replace a photo that is already there
        overwrite: 'false',
        public_id: publicId,
        timestamp: String(Math.floor(now().getTime() / 1000)),
        transformation: STORED_AS,
      };
      const signature = cloudinary.utils.api_sign_request(signed, env.CLOUDINARY_API_SECRET);
      return {
        uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        publicId,
        fields: { ...signed, api_key: env.CLOUDINARY_API_KEY, signature },
      };
    },

    async findPhoto(publicId) {
      try {
        const response: unknown = await cloudinary.api.resource(publicId, {
          cloud_name: cloudName,
          api_key: env.CLOUDINARY_API_KEY,
          api_secret: env.CLOUDINARY_API_SECRET,
          timeout: REQUEST_TIMEOUT_MS,
        });
        const photo = ResourceSchema.parse(response);
        return {
          publicId: photo.public_id,
          secureUrl: photo.secure_url,
          width: photo.width,
          height: photo.height,
          bytes: photo.bytes,
          format: photo.format,
        };
      } catch (error) {
        if (NotFoundSchema.safeParse(error).success) return null;
        if (error instanceof Error) throw error;
        // The SDK rejects with a plain object, which would reach the log as "[object Object]"
        throw new Error('Cloudinary request failed', { cause: error });
      }
    },

    photoUrl(publicId, size) {
      return `https://res.cloudinary.com/${cloudName}/image/upload/${DELIVERED_AS[size]}/${publicId}`;
    },
  };
}
