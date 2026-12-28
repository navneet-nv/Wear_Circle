import type { RecommendRequest, Season } from '@wearwise/shared';
import { mentions, normalise } from './keywords.ts';

// India has one time zone and never changes its clocks
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar date in India, as YYYY-MM-DD. The server's own clock runs on UTC. */
export function dateInIndia(now: Date): string {
  return new Date(now.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

/** The usual season in most of India on a date (YYYY-MM-DD). October and November suit anything. */
export function seasonInIndia(date: string): Season {
  const month = Number(date.slice(5, 7));
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 6) return 'summer';
  if (month <= 9) return 'monsoon';
  return 'all';
}

const HILL_TOWNS = [
  'shimla',
  'manali',
  'kullu',
  'kasol',
  'spiti',
  'dalhousie',
  'dharamshala',
  'dharamsala',
  'mcleod ganj',
  'mcleodganj',
  'mussoorie',
  'nainital',
  'auli',
  'kedarnath',
  'badrinath',
  'srinagar',
  'gulmarg',
  'pahalgam',
  'kashmir',
  'leh',
  'ladakh',
  'darjeeling',
  'gangtok',
  'sikkim',
  'shillong',
  'tawang',
  'ooty',
  'kodaikanal',
  'munnar',
  'hill station',
];

/** Hill towns are a step colder than the calendar says: mild in summer, cold from October on. */
export function seasonAtPlace(
  season: Season,
  { text, city = '' }: Pick<RecommendRequest, 'text' | 'city'>,
): Season {
  if (!mentions(normalise(`${text} ${city}`), HILL_TOWNS)) return season;
  if (season === 'summer') return 'all';
  return season === 'all' ? 'winter' : season;
}
