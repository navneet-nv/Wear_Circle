import type { Item } from '@wearwise/shared';
import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRestoreItem } from '../hooks/use-item-actions';
import { daysLeft } from '../recovery';

/** `now` comes from the page, so every row counts from the same moment. */
export function DeletedItemRow({ item, now }: { item: Item; now: number }) {
  const restore = useRestoreItem();
  const name = item.attributes?.name ?? 'Photo without details';
  const days = daysLeft(item.deletedAt ?? new Date(now).toISOString(), now);

  return (
    <li className="flex items-center gap-4 py-3">
      <img
        src={item.thumbUrl}
        alt={name}
        width={400}
        height={500}
        loading="lazy"
        className="aspect-4/5 w-16 shrink-0 rounded-xl bg-secondary object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 leading-snug font-semibold break-words">{name}</p>
        <p className="text-muted-foreground">{days === 1 ? 'Last day' : `${days} days left`}</p>
      </div>
      <Button
        variant="secondary"
        aria-label={`Restore ${name}`}
        disabled={restore.isPending}
        onClick={() => restore.mutate(item.id)}
        className="h-11 px-4 text-base"
      >
        <Undo2 aria-hidden /> Restore
      </Button>
    </li>
  );
}
