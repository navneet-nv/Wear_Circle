import { z } from 'zod';

const VISITS = 'wearcircle.visits';
const DECLINED = 'wearcircle.install-declined';
/** Coming back sooner than this is still the same visit. */
const BREAK = 30 * 60 * 1000;

const VisitsSchema = z.object({ count: z.number().int().positive(), lastAt: z.number() });
type Visits = z.infer<typeof VisitsSchema>;

function read(): Visits | null {
  try {
    return VisitsSchema.parse(JSON.parse(localStorage.getItem(VISITS) ?? ''));
  } catch {
    // The first visit, or the browser blocks storage
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Then every visit is the first one, and we never ask
  }
}

/** Counts this visit, and says how many there were so far. */
export function countVisit(now = Date.now()): number {
  const before = read();
  const isNew = !before || now - before.lastAt >= BREAK;
  const count = (before?.count ?? 0) + (isNew ? 1 : 0);
  write(VISITS, JSON.stringify({ count, lastAt: now } satisfies Visits));
  return count;
}

export const rememberDeclined = () => write(DECLINED, 'yes');

export function hasDeclined(): boolean {
  try {
    return localStorage.getItem(DECLINED) !== null;
  } catch {
    return false;
  }
}
