import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BackToWardrobe } from '../components/BackToWardrobe';
import { DeletedItemRow } from '../components/DeletedItemRow';
import { useDeletedItems } from '../hooks/use-deleted-items';

export function DeletedItemsPage() {
  const { data, error, isPending, isFetching, refetch } = useDeletedItems();
  const [now] = useState(() => Date.now());

  return (
    <div className="max-w-2xl space-y-4">
      <BackToWardrobe />
      <h1 className="display text-5xl sm:text-6xl">Recently deleted</h1>
      <p className="text-lg text-muted-foreground">
        Deleted items stay here for 7 days. Then they and their photos are gone for good.
      </p>
      {isPending ? (
        <div role="status" aria-label="Loading deleted items" className="space-y-4 pt-2">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : !data ? (
        <div role="alert" className="space-y-4 pt-2">
          <p>{error.message}</p>
          <Button size="lg" disabled={isFetching} onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : data.data.length === 0 ? (
        <p className="rounded-2xl bg-secondary px-4 py-8 text-center font-medium">
          Nothing here. You have not deleted anything in the last 7 days.
        </p>
      ) : (
        <ul className="divide-y">
          {data.data.map((item) => (
            <DeletedItemRow key={item.id} item={item} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}
