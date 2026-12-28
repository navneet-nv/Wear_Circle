import type { Item } from '@wearwise/shared';

const dates = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });

export function WearStats({ stats }: { stats: Item['stats'] }) {
  const { wearCount, lastWornAt } = stats;
  if (wearCount === 0) return <p className="text-muted-foreground">Not worn yet</p>;
  return (
    <p className="text-muted-foreground">
      Worn {wearCount === 1 ? 'once' : `${wearCount} times`}
      {lastWornAt && `, last on ${dates.format(new Date(lastWornAt))}`}
    </p>
  );
}
