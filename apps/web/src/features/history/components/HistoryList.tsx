import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { Fragment, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadMore } from '@/features/wardrobe/components/LoadMore';

type Props<Entry> = {
  query: UseInfiniteQueryResult<{ pages: { data: Entry[] }[] }>;
  label: string;
  /** Shown while there is nothing in the list. */
  empty: ReactNode;
  children: (entry: Entry) => ReactNode;
};

/** A list that loads page by page, with everything that can happen on the way. */
export function HistoryList<Entry extends { id: string }>(props: Props<Entry>) {
  const { query, label, empty, children } = props;
  const { data, error, isPending, isFetching, refetch } = query;

  if (isPending) {
    return (
      <div role="status" aria-label="Loading your history" className="space-y-3">
        <Skeleton className="h-40 w-full rounded-3xl" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    );
  }
  if (!data) {
    return (
      <div role="alert" className="space-y-4">
        <h2 className="display text-4xl">We could not load your history</h2>
        <p className="text-muted-foreground">{error?.message}</p>
        <Button size="lg" disabled={isFetching} onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const entries = data.pages.flatMap((page) => page.data);
  if (entries.length === 0) return empty;
  return (
    <>
      <ul aria-label={label} className="space-y-3">
        {entries.map((entry) => (
          <Fragment key={entry.id}>{children(entry)}</Fragment>
        ))}
      </ul>
      {query.hasNextPage && (
        <LoadMore
          isLoading={query.isFetchingNextPage}
          isPaused={isFetching || query.isFetchNextPageError}
          error={query.isFetchNextPageError ? error?.message : undefined}
          onLoad={query.fetchNextPage}
        />
      )}
    </>
  );
}
