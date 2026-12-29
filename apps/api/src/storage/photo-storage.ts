import type { UploadSignature } from '@wearcircle/shared';

export type StoredPhoto = {
  publicId: string;
  secureUrl: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
};

/**
 * `small`, `thumb`, `medium` and `large` are the same crop. `analysis` is what the AI sees: large enough to
 * recognise clothes, small enough to be cheap.
 */
export type PhotoSize = 'small' | 'thumb' | 'medium' | 'large' | 'full' | 'analysis';

/** What the API needs from an image host. Cloudinary in production, a fake in tests. */
export interface PhotoStorage {
  /** Permission for the browser to upload one photo under exactly this ID. */
  signUpload(publicId: string): UploadSignature;
  /** Null when no photo with this ID exists. */
  findPhoto(publicId: string): Promise<StoredPhoto | null>;
  /** Removes the photo and its cached copies. Fine to repeat: a photo that is gone stays gone. */
  deletePhoto(publicId: string): Promise<void>;
  /** Removes every photo of one user, as named by `userFolder`. Refuses any other folder. */
  deleteFolder(folder: string): Promise<void>;
  /** A resized, re-encoded copy. The stored original is never linked. */
  photoUrl(publicId: string, size: PhotoSize): string;
}
