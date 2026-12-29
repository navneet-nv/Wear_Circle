import type { Item } from '@wearcircle/shared';
import { dayInWords, today } from '@/lib/days';

export function WearStats({ stats }: { stats: Item['stats'] }) {
  const { wearCount, lastWornAt } = stats;
  if (wearCount === 0) return <p className="text-muted-foreground">Not worn yet</p>;
  const times = wearCount === 1 ? 'once' : `${wearCount} times`;
  const day = lastWornAt?.slice(0, 10);
  // "I'll wear this" can be about a day that is still ahead
  const isPlanned = day !== undefined && day > today();
  return (
    <p className="text-muted-foreground">
      {isPlanned && wearCount === 1
        ? `Planned for ${dayInWords(day)}`
        : `Worn ${isPlanned ? 'or planned ' : ''}${times}${day ? `, last ${dayInWords(day)}` : ''}`}
    </p>
  );
}
