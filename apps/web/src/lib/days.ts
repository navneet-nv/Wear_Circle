import { dateInIndia } from '@wearcircle/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

const format = (options: Intl.DateTimeFormatOptions) =>
  // A calendar day has no time zone. It is stored as midnight UTC, so it is read as that too.
  new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options });
const withinYear = format({ weekday: 'short', day: 'numeric', month: 'short' });
const otherYear = format({ day: 'numeric', month: 'short', year: 'numeric' });

export const today = (): string => dateInIndia(new Date());

/** A day (YYYY-MM-DD) in words: "today", "tomorrow", "Sat, 14 Feb" or "14 Feb 2027". */
export function dayInWords(day: string, now = today()): string {
  const distance = Math.round((Date.parse(day) - Date.parse(now)) / DAY_MS);
  if (distance === 0) return 'today';
  if (distance === 1) return 'tomorrow';
  if (distance === -1) return 'yesterday';
  const isThisYear = day.slice(0, 4) === now.slice(0, 4);
  return (isThisYear ? withinYear : otherYear).format(new Date(day));
}
