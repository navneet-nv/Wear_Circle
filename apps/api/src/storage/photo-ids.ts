import { randomUUID } from 'node:crypto';
import type { Env } from '../config/env.ts';

/** The app's first name. It stays: photos are already stored there, and nobody sees it. */
const ROOT = 'wearwise';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Every photo lives under its owner's folder, so the ID itself says who it belongs to. */
export function userFolder(appEnv: Env['APP_ENV'], userId: string): string {
  return `${ROOT}/${appEnv}/users/${userId}`;
}

/** Exactly the folder of one user: never a shorter path, which would hold those of everybody. */
export const isUserFolder = (folder: string): boolean =>
  new RegExp(`^${ROOT}/(dev|staging|prod)/users/[0-9a-f]{24}$`).test(folder);

export function newPhotoId(appEnv: Env['APP_ENV'], userId: string): string {
  return `${userFolder(appEnv, userId)}/${randomUUID()}`;
}

/** True only for IDs that newPhotoId could have made for this user. */
export function isOwnPhotoId(appEnv: Env['APP_ENV'], userId: string, publicId: string): boolean {
  const prefix = `${userFolder(appEnv, userId)}/`;
  return publicId.startsWith(prefix) && UUID.test(publicId.slice(prefix.length));
}
