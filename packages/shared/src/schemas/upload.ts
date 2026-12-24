import { z } from 'zod';

/** Checked in the browser before uploading and by the API afterwards. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const PHOTO_FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'heic'] as const;

/**
 * Returned by POST /uploads/signature. The browser posts `fields` unchanged, plus the file, to
 * `uploadUrl`. Changing any field breaks the signature, and it is only good for this one photo.
 */
export const UploadSignatureSchema = z.object({
  uploadUrl: z.url(),
  publicId: z.string(),
  fields: z.record(z.string(), z.string()),
});
export type UploadSignature = z.infer<typeof UploadSignatureSchema>;
