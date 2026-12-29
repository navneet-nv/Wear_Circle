import { ITEM_RECOVERY_DAYS } from '@wearcircle/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days in which a deleted item can still be restored; the last, started day counts. */
export function daysLeft(deletedAt: string, now: number): number {
  const end = Date.parse(deletedAt) + ITEM_RECOVERY_DAYS * DAY_MS;
  return Math.min(ITEM_RECOVERY_DAYS, Math.max(0, Math.ceil((end - now) / DAY_MS)));
}
