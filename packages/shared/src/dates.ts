// India has one time zone and never changes its clocks
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar date in India, as YYYY-MM-DD, wherever the server or the phone is. */
export function dateInIndia(now: Date): string {
  return new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}
