import { PHOTO_FORMATS } from '@wearcircle/shared';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import type { Env } from '../config/env.ts';
import { isUserFolder } from './photo-ids.ts';
import type { PhotoSize, PhotoStorage } from './photo-storage.ts';

const REQUEST_TIMEOUT_MS = 8000;
// Up to 1000 photos in one request, which no user is waiting for
const DELETE_FOLDER_TIMEOUT_MS = 60_000;
const MAX_DELETE_ROUNDS = 10;

// Applied before storing: caps the size and removes the metadata (including the GPS position),
// which Cloudinary would otherwise keep
const STORED_AS = 'c_limit,fl_force_strip,h_2000,w_2000';

const DELIVERED_AS: Record<PhotoSize, string> = {
  small: 'c_fill,g_auto,w_200,h_250,f_auto,q_auto',
  thumb: 'c_fill,g_auto,w_400,h_500,f_auto,q_auto',
  medium: 'c_fill,g_auto,w_600,h_750,f_auto,q_auto',
  large: 'c_fill,g_auto,w_800,h_1000,f_auto,q_auto',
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
const DestroySchema = z.object({ result: z.enum(['ok', 'not found']) });
const DeleteFolderSchema = z.object({ partial: z.boolean(), next_cursor: z.string().optional() });

type CloudinaryEnv = Pick<
  Env,
  'CLOUDINARY_CLOUD_NAME' | 'CLOUDINARY_API_KEY' | 'CLOUDINARY_API_SECRET'
>;

/** The SDK rejects with a plain object, which would reach the log as "[object Object]". */
function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Cloudinary request failed', { cause: error });
}

export function createCloudinaryStorage(
  env: CloudinaryEnv,
  now: () => Date = () => new Date(),
): PhotoStorage {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const requestOptions = {
    cloud_name: cloudName,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    timeout: REQUEST_TIMEOUT_MS,
  };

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
        const response: unknown = await cloudinary.api.resource(publicId, { ...requestOptions });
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
        throw asError(error);
      }
    },

    async deletePhoto(publicId) {
      try {
        // Without `invalidate`, copies stay on the delivery network for weeks
        const options = { ...requestOptions, invalidate: true };
        const response: unknown = await cloudinary.uploader.destroy(publicId, options);
        DestroySchema.parse(response);
      } catch (error) {
        throw asError(error);
      }
    },

    async deleteFolder(folder) {
      if (!isUserFolder(folder)) throw new Error('Refused to delete: not the folder of one user');
      const options = { ...requestOptions, timeout: DELETE_FOLDER_TIMEOUT_MS, invalidate: true };
      let cursor: string | undefined;
      for (let round = 0; round < MAX_DELETE_ROUNDS; round++) {
        let answer: z.infer<typeof DeleteFolderSchema>;
        try {
          const response: unknown = await cloudinary.api.delete_resources_by_prefix(`${folder}/`, {
            ...options,
            ...(cursor && { next_cursor: cursor }),
          });
          answer = DeleteFolderSchema.parse(response);
        } catch (error) {
          throw asError(error);
        }
        if (!answer.partial) return;
        cursor = answer.next_cursor;
      }
      // The next attempt of the job goes on from here
      throw new Error('There are still photos left to delete');
    },

    photoUrl(publicId, size) {
      return `https://res.cloudinary.com/${cloudName}/image/upload/${DELIVERED_AS[size]}/${publicId}`;
    },
  };
}
