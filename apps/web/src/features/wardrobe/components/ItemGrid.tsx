import type { Item } from '@wearcircle/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ItemCard } from './ItemCard';

const COLUMNS =
  'grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:gap-x-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6';
const PLACEHOLDERS = [0, 1, 2, 3, 4, 5];

export function ItemGrid({ items, isStale }: { items: Item[]; isStale: boolean }) {
  return (
    <ul
      aria-busy={isStale}
      className={cn(COLUMNS, 'transition-opacity', isStale && 'pointer-events-none opacity-50')}
    >
      {items.map((item) => (
        <ItemCard key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function ItemGridLoading() {
  return (
    <div role="status" aria-label="Loading your clothes" className={COLUMNS}>
      {PLACEHOLDERS.map((index) => (
        <div key={index} className="space-y-2.5">
          <Skeleton className="aspect-4/5 w-full rounded-2xl" />
          <Skeleton className="h-5 w-3/4" />
        </div>
      ))}
    </div>
  );
}
