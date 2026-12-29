import { randomUUID } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { CURRENT_POLICY, MeSchema } from '@wearcircle/shared';

export const API = 'http://localhost:4100';

/** Every test has its own user, so tests can run side by side and again and again. */
export const newEmail = () => `asha-${randomUUID()}@example.test`;

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

const PHOTOS = {
  shirt: [240, 240, 240],
  trousers: [20, 20, 20],
  loafers: [107, 58, 34],
  wall: [200, 180, 160],
} as const;

/**
 * A real photo file of one colour. The fake AI goes by the height, because the app sends no file
 * names: see fake-photo-host.ts of the API tests, which has the same order.
 */
export function photo(kind: keyof typeof PHOTOS) {
  const [red, green, blue] = PHOTOS[kind];
  const width = 400;
  const height = 500 + 10 * Object.keys(PHOTOS).indexOf(kind);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 8 bits for each of red, green and blue
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.alloc(width * 3, Buffer.from([red, green, blue])),
  ]);
  const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))];
  return {
    name: `${kind}.png`,
    mimeType: 'image/png',
    buffer: Buffer.concat([signature, ...parts]),
  };
}

export const OUTFIT = [photo('shirt'), photo('trousers'), photo('loafers')];

/** Chooses files in the open upload panel. On phones the first button is the camera. */
export async function choosePhotos(page: Page, photos: ReturnType<typeof photo>[]) {
  await page.getByRole('dialog').locator('input[type=file]').last().setInputFiles(photos);
}

/** A user who is past the welcome steps and already signed in. Returns our ID for them. */
export async function signedInUser(page: Page, request: APIRequestContext): Promise<string> {
  const email = newEmail();
  const answer = await request.patch(`${API}/api/v1/me`, {
    headers: { Authorization: `Bearer e2e:${email}` },
    data: { onboardingCompleted: true, consent: { policyVersion: CURRENT_POLICY } },
  });
  expect(answer.status()).toBe(200);
  await page.addInitScript((user) => localStorage.setItem('e2e-user', user), email);
  return MeSchema.parse(await answer.json()).id;
}

export async function expectNoAccessibilityProblems(page: Page) {
  // The landing page dyes itself again and again. Halfway, the text has its new colour already and
  // the cloth behind it does not, so the page has to hold still while it is measured.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null))),
  );
  const { violations } = await new AxeBuilder({ page }).analyze();
  await page.emulateMedia({ reducedMotion: null });
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html ?? ''}`)).toEqual([]);
}
