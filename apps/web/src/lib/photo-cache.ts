/** Where the service worker keeps small photos of clothes, so the wardrobe opens at once. */
export const PHOTO_CACHE = 'clothes-photos';

/** For when somebody signs out: the next person on this device must not find their photos. */
export async function forgetPhotos(): Promise<void> {
  // Missing on pages without https, where there is no service worker either
  if (!('caches' in window)) return;
  try {
    await window.caches.delete(PHOTO_CACHE);
  } catch {
    // The browser blocks storage, so nothing was kept
  }
}
