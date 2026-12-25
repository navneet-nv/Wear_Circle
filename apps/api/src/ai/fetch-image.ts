import { AiError } from './ai-error.ts';

const MAX_BYTES = 15 * 1024 * 1024;
const READABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * Downloads a photo and returns it as a data URL. Sending the bytes instead of the address means
 * the AI provider never learns where our users' photos are stored.
 */
export async function fetchImageAsDataUrl(
  imageUrl: string,
  signal: AbortSignal,
  fetchFn: typeof fetch,
): Promise<string> {
  let response: Response;
  try {
    response = await fetchFn(imageUrl, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiError('image_unavailable', 'The photo could not be downloaded');
  }
  if (!response.ok) {
    throw new AiError('image_unavailable', `The photo download answered ${response.status}`);
  }

  const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!READABLE_TYPES.includes(type)) {
    throw new AiError('rejected', `The photo has a type the AI cannot read: ${type || 'unknown'}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) {
    throw new AiError('rejected', `The photo has an unusable size: ${bytes.length} bytes`);
  }
  return `data:${type};base64,${bytes.toString('base64')}`;
}
