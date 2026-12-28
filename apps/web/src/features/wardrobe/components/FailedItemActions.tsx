import { RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDeleteItem, useReanalyseItem } from '../hooks/use-item-actions';

export function FailedItemActions({ itemId }: { itemId: string }) {
  const reanalyse = useReanalyseItem();
  const remove = useDeleteItem();
  const isBusy = reanalyse.isPending || remove.isPending;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={isBusy}
        onClick={() => reanalyse.mutate(itemId)}
        className="h-11 flex-1"
      >
        <RotateCcw aria-hidden /> Retry
      </Button>
      <Button
        variant="destructive"
        disabled={isBusy}
        onClick={() => remove.mutate(itemId)}
        className="h-11 flex-1"
      >
        <Trash2 aria-hidden /> Delete
      </Button>
    </div>
  );
}
