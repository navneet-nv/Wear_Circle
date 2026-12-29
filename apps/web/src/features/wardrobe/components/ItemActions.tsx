import type { Item } from '@wearcircle/shared';
import { Archive, ArchiveRestore, Sparkles, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useDeleteItem, useReanalyseItem, useUpdateItem } from '../hooks/use-item-actions';
import { AFTER_DELETE, WARDROBE_PATH } from '../navigation';
import { ConfirmDialog } from './ConfirmDialog';

const BUTTON = 'h-11 px-4 text-base';

type Props = { item: Item; name: string; hasChanges: boolean };

export function ItemActions({ item, name, hasChanges }: Props) {
  const navigate = useNavigate();
  const update = useUpdateItem(item);
  const reanalyse = useReanalyseItem();
  const remove = useDeleteItem();
  const isArchived = item.status === 'archived';
  const isBusy = update.isPending || reanalyse.isPending || remove.isPending;

  const setArchived = (archived: boolean) =>
    update.mutate(
      { archived },
      {
        onSuccess: () => toast.success(archived ? 'Moved to the archive' : 'Back in your wardrobe'),
      },
    );

  const analyseButton = (
    <Button variant="secondary" disabled={isBusy || hasChanges} className={BUTTON}>
      <Sparkles aria-hidden /> Analyse again
    </Button>
  );

  return (
    <section aria-label="Actions" className="space-y-3 border-t pt-6">
      <div className="flex flex-wrap gap-2">
        {!isArchived &&
          (item.attributesSource === 'user_edited' ? (
            <ConfirmDialog
              trigger={analyseButton}
              title="Replace your changes?"
              text="You edited this item. Analysing it again replaces the details above with what the AI sees. Your purchase info stays."
              confirmLabel="Analyse again"
              onConfirm={() => reanalyse.mutate({ id: item.id, replaceEdits: true })}
            />
          ) : (
            <Button
              variant="secondary"
              disabled={isBusy || hasChanges}
              onClick={() => reanalyse.mutate({ id: item.id, replaceEdits: false })}
              className={BUTTON}
            >
              <Sparkles aria-hidden /> Analyse again
            </Button>
          ))}
        <Button
          variant="secondary"
          disabled={isBusy}
          onClick={() => setArchived(!isArchived)}
          className={BUTTON}
        >
          {isArchived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          {isArchived ? 'Take out of the archive' : 'Archive'}
        </Button>
        <ConfirmDialog
          trigger={
            <Button variant="destructive" disabled={isBusy} className={BUTTON}>
              <Trash2 aria-hidden /> Delete
            </Button>
          }
          title={`Delete ${name}?`}
          text="You can restore it for 7 days under “Recently deleted”. After that, the item and its photo are gone for good."
          confirmLabel="Delete"
          confirmVariant="destructive"
          onConfirm={() =>
            remove.mutate(item.id, {
              onSuccess: () => void navigate(WARDROBE_PATH, { replace: true, state: AFTER_DELETE }),
            })
          }
        />
      </div>
      {hasChanges && !isArchived && (
        <p className="text-sm text-muted-foreground">
          Save or discard your changes before analysing again.
        </p>
      )}
    </section>
  );
}
