// The library normally loads itself into its web worker from a public CDN. Serving our own copy
// keeps photos away from third-party code and works with our Content-Security-Policy.
import workerScriptUrl from 'browser-image-compression/dist/browser-image-compression.js?url';

const MAX_SIDE_PX = 1600;
const QUALITY = 0.8;

// Some Android file pickers leave the type of HEIC photos empty, so the name counts too
const isHeic = (file: File) => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

/**
 * Shrinks a photo before upload, which also drops its GPS position. Most browsers cannot open HEIC;
 * those go up unchanged and are cleaned on arrival. Returns null if the file is not a photo.
 */
export async function compressPhoto(file: File, signal?: AbortSignal): Promise<Blob | null> {
  const heic = isHeic(file);
  if (!heic && !file.type.startsWith('image/')) return null;
  try {
    // Loaded on first use: most visits never upload anything
    const { default: imageCompression } = await import('browser-image-compression');
    return await imageCompression(file, {
      maxWidthOrHeight: MAX_SIDE_PX,
      initialQuality: QUALITY,
      useWebWorker: true,
      libURL: new URL(workerScriptUrl, window.location.href).href,
      ...(signal && { signal }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return heic ? file : null;
  }
}
