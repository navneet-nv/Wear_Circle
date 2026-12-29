import type { VitePWAOptions } from 'vite-plugin-pwa';
import { PHOTO_CACHE } from './src/lib/photo-cache.ts';

const DAY = 24 * 60 * 60;

/**
 * What makes WearCircle installable, and what the service worker may keep on the device.
 *
 * It keeps two things: the files of the app itself, and small photos of clothes. Answers of the API
 * are personal and change all the time, so no rule here may ever match them.
 */
export const pwaOptions = {
  // A new version waits until the user agrees: a reload could lose what they are typing
  registerType: 'prompt',
  // `UpdateBanner` registers it, so visitors of the landing page do not download the whole app
  injectRegister: false,
  manifest: {
    id: '/app',
    name: 'WearCircle',
    short_name: 'WearCircle',
    description: 'Outfits for any occasion, made from clothes you already own.',
    lang: 'en',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    theme_color: '#ffffff',
    background_color: '#ffffff',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,svg,woff2}'],
    // Real files, such as robots.txt or /.well-known/assetlinks.json, are not pages of the app
    navigateFallbackDenylist: [/\/[^/?]+\.[^/]+$/],
    runtimeCaching: [
      {
        // Only the cropped copies, never the full photo
        urlPattern: /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/c_fill,/,
        handler: 'StaleWhileRevalidate',
        options: {
          cacheName: PHOTO_CACHE,
          expiration: { maxEntries: 300, maxAgeSeconds: 30 * DAY },
          // Without CORS the browser hides the answer from us: errors would be kept as well, and
          // each photo would count as several megabytes of storage
          fetchOptions: { mode: 'cors', credentials: 'omit' },
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
  },
} satisfies Partial<VitePWAOptions>;
