import type { ClothName } from '@/cloth/cloths';

/** The home page wears something different through the day. */
export function clothForHour(hour: number): ClothName {
  if (hour < 5) return 'college';
  if (hour < 11) return 'haldi';
  if (hour < 16) return 'interview';
  if (hour < 19) return 'mehndi';
  return 'reception';
}
