import { RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDeleteItem, useReanalyseItem } from '../hooks/use-item-actions';

type Props = { itemId: string; onDeleted?: () => void };

export function FailedItemActions({ itemId, onDeleted }: Props) {
  const reanalyse = useReanalyseItem();
  const remove = useDeleteItem();
  const isBusy = reanalyse.isPending || remove.isPending;

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={isBusy}
        onClick={() => reanalyse.mutate({ id: itemId, replaceEdits: false })}
        className="h-11 flex-1"
      >
        <RotateCcw aria-hidden /> Retry
      </Button>
      <Button
        variant="destructive"
        disabled={isBusy}
        onClick={() => remove.mutate(itemId, { onSuccess: () => onDeleted?.() })}
        className="h-11 flex-1"
      >
        <Trash2 aria-hidden /> Delete
      </Button>
    </div>
  );
}
