import { useNavigate, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { BackToWardrobe } from '../components/BackToWardrobe';
import { FailedItemActions } from '../components/FailedItemActions';
import { ItemForm } from '../components/ItemForm';
import { ItemPhoto } from '../components/ItemPhoto';
import { WearStats } from '../components/WearStats';
import { useItem } from '../hooks/use-item';
import { FAILURE_LABELS } from '../labels';
import { WARDROBE_PATH } from '../navigation';

const NOTE = 'rounded-2xl bg-secondary px-4 py-3';
const TITLE = 'display text-5xl break-words sm:text-6xl';

export function ItemPage() {
  const { itemId = '' } = useParams();
  const navigate = useNavigate();
  const { data: item, error, isPending, isFetching, refetch } = useItem(itemId);

  // 400 is an address that cannot be an item. It may still be on screen from before it was deleted.
  if (error instanceof ApiError && [400, 404].includes(error.status)) {
    return (
      <div className="space-y-4">
        <BackToWardrobe />
        <h1 className="display text-4xl">This item is not in your wardrobe</h1>
        <p className="text-muted-foreground">It may have been deleted.</p>
      </div>
    );
  }

  if (isPending) {
    return (
      <div role="status" aria-label="Loading the item" className="grid gap-6 md:grid-cols-2">
        <Skeleton className="aspect-4/5 max-h-[60dvh] w-full rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div role="alert" className="max-w-md space-y-4">
        <BackToWardrobe />
        <h1 className="display text-4xl">We could not load this item</h1>
        <p className="text-muted-foreground">{error?.message}</p>
        <Button size="lg" disabled={isFetching} onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const { attributes, status, failureReason } = item;
  const isAnalysing = status === 'processing';
  return (
    <div className="space-y-3">
      <BackToWardrobe />
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
        <div className="md:sticky md:top-4">
          <ItemPhoto item={item} />
        </div>
        <div className="max-w-2xl min-w-0 space-y-6">
          {isAnalysing && (
            <div role="status" className="space-y-2">
              <h1 className={TITLE}>Analysing…</h1>
              <p className="text-lg text-muted-foreground">
                This usually takes a few seconds. Then you can check the details here.
              </p>
            </div>
          )}
          {status === 'failed' && (
            <div className="space-y-2">
              <h1 className={TITLE}>That did not work</h1>
              <p className="text-lg text-muted-foreground">
                {FAILURE_LABELS[failureReason ?? 'ai_error']}
              </p>
              <div className="max-w-xs">
                <FailedItemActions
                  itemId={item.id}
                  onDeleted={() => void navigate(WARDROBE_PATH, { replace: true })}
                />
              </div>
            </div>
          )}
          {!isAnalysing && status !== 'failed' && attributes && (
            <>
              <div className="space-y-2">
                <h1 className={TITLE}>{attributes.name}</h1>
                <WearStats stats={item.stats} />
              </div>
              {status === 'archived' && (
                <p className={NOTE}>This item is in the archive, not in your wardrobe.</p>
              )}
              {failureReason && (
                <p className={NOTE}>
                  Analysing it again did not work, so these are the earlier details.{' '}
                  {FAILURE_LABELS[failureReason]}
                </p>
              )}
              <ItemForm item={item} attributes={attributes} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
