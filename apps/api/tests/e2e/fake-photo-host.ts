import type { ItemAnalysis, ItemAttributes } from '@wearcircle/shared';
import express, { Router } from 'express';
import type { PhotoStorage } from '../../src/storage/photo-storage.ts';

const attributes = (change: Partial<ItemAttributes>): ItemAnalysis => ({
  isClothing: true,
  confidence: 0.95,
  attributes: {
    name: 'White party shirt',
    slot: 'top',
    category: 'shirt',
    colors: [{ name: 'white', hex: '#ffffff', share: 1 }],
    pattern: 'solid',
    formality: 3,
    warmth: 2,
    seasons: ['all'],
    occasions: ['party'],
    styleTags: [],
    description: 'A plain white shirt.',
    ...change,
  },
});

/** What the fake AI sees in the test photos. */
export const ANALYSES: Record<string, ItemAnalysis> = {
  shirt: attributes({}),
  trousers: attributes({
    name: 'Black trousers',
    slot: 'bottom',
    category: 'trousers',
    colors: [{ name: 'black', hex: '#111111', share: 1 }],
    description: 'Slim black trousers.',
  }),
  loafers: attributes({
    name: 'Brown loafers',
    slot: 'footwear',
    category: 'loafers',
    colors: [{ name: 'brown', hex: '#6b3a22', share: 1 }],
    description: 'Brown leather loafers.',
  }),
  wall: { isClothing: false, confidence: 0.9, attributes: null },
};

/**
 * The app sends no file names, so a photo is known by its height in pixels: 500 is the first one
 * above, 510 the second. Every PNG has its height at this place. See helpers.ts of the web tests.
 */
function kindOf(png: Buffer): string {
  const kind = Object.keys(ANALYSES)[(png.readUInt32BE(20) - 500) / 10];
  if (!kind) throw new Error('This is not one of the test photos');
  return kind;
}

type Photo = { bytes: Buffer; type: string; kind: string };

/** Stands in for Cloudinary: takes real uploads from the browser and shows them again. */
export function createFakePhotoHost(baseUrl: string) {
  const photos = new Map<string, Photo>();
  const inFolder = (folder: string) =>
    [...photos.keys()].filter((id) => id.startsWith(`${folder}/`));

  const storage: PhotoStorage = {
    signUpload: (publicId) => ({
      uploadUrl: `${baseUrl}/photos`,
      publicId,
      fields: { public_id: publicId },
    }),
    findPhoto: (publicId) => {
      const photo = photos.get(publicId);
      if (!photo) return Promise.resolve(null);
      return Promise.resolve({
        publicId,
        secureUrl: `${baseUrl}/photos/${publicId}`,
        width: 800,
        height: 1000,
        bytes: photo.bytes.length,
        format: 'jpg',
      });
    },
    deletePhoto: (publicId) => {
      photos.delete(publicId);
      return Promise.resolve();
    },
    deleteFolder: (folder) => {
      inFolder(folder).forEach((id) => photos.delete(id));
      return Promise.resolve();
    },
    // The kind is part of the address, because that is all the AI gets
    photoUrl: (publicId, size) =>
      `${baseUrl}/photos/${publicId}?size=${size}&kind=${photos.get(publicId)?.kind ?? 'gone'}`,
  };

  const router = Router();
  router.use('/photos', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    next();
  });
  // Browsers ask first, because the app follows the progress of an upload
  router.options('/photos', (_req, res) => {
    res.sendStatus(204);
  });
  router.post('/photos', express.raw({ type: () => true, limit: '12mb' }), async (req, res) => {
    const headers = { 'Content-Type': req.get('content-type') ?? '' };
    const form = await new Response(req.body as Buffer<ArrayBuffer>, { headers }).formData();
    const publicId = form.get('public_id');
    const file = form.get('file');
    if (typeof publicId !== 'string' || !(file instanceof File)) {
      res.status(400).json({});
      return;
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    photos.set(publicId, { bytes, type: file.type, kind: kindOf(bytes) });
    res.json({});
  });
  router.get('/photos/*path', (req, res) => {
    const photo = photos.get(req.params.path.join('/'));
    if (!photo) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin').type(photo.type);
    res.send(photo.bytes);
  });

  return { storage, router, countIn: (folder: string) => inFolder(folder).length };
}
