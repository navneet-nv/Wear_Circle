import { SLOTS } from '@wearcircle/shared';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { BackToWardrobe } from '../components/BackToWardrobe';
import { EmptyWardrobe } from '../components/EmptyWardrobe';
import { FilterBar } from '../components/FilterBar';
import { ItemGrid, ItemGridLoading } from '../components/ItemGrid';
import { LoadMore } from '../components/LoadMore';
import { OccasionSelect } from '../components/OccasionSelect';
import { SearchField } from '../components/SearchField';
import { ALL_SLOTS } from '../components/SlotTabList';
import { WardrobeMenu } from '../components/WardrobeMenu';
import { WardrobeProgress } from '../components/WardrobeProgress';
import { useAnalysisPolling } from '../hooks/use-analysis-polling';
import { useItems } from '../hooks/use-items';
import { useOpenUploads } from '../hooks/use-open-uploads';
import { useWardrobeFilters } from '../hooks/use-wardrobe-filters';

export function WardrobePage() {
  const { filters, setFilters, clearFilters } = useWardrobeFilters();
  const openUploads = useOpenUploads();
  const list = useItems(filters);
  const items = list.data?.pages.flatMap((page) => page.data) ?? [];
  const analysing = useAnalysisPolling(items.some(({ status }) => status === 'processing'));

  const { status, ...choices } = filters;
  const isArchive = status === 'archived';
  const isFiltered = Object.keys(choices).length > 0;
  // While a filter changes, "nothing" is still the answer to the previous one
  const isLoading = list.isPending || (list.isPlaceholderData && items.length === 0);
  const isEmpty = !isLoading && !list.isError && items.length === 0;
  const slot = filters.slot ?? ALL_SLOTS;

  const addClothes = () => {
    // New photos match no filter until they are analysed, so they would stay out of sight
    if (isFiltered) clearFilters();
    openUploads();
  };

  if (isEmpty && !isFiltered && !isArchive) {
    return (
      <>
        <h1 className="sr-only">Wardrobe</h1>
        <div className="flex justify-end">
          <WardrobeMenu className="size-11 rounded-full" />
        </div>
        <EmptyWardrobe onAdd={addClothes} />
      </>
    );
  }

  return (
    <>
      {isArchive && <BackToWardrobe />}
      {/* Two rows on a phone; on a laptop everything fits on one */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-4">
        <h1 className="display flex-1 text-5xl sm:text-6xl">
          {isArchive ? 'Archive' : 'Wardrobe'}
        </h1>
        {!isArchive && (
          <div className="flex items-center gap-2 lg:order-last">
            <WardrobeMenu className="size-11 rounded-full" />
            <Button
              size="lg"
              aria-label="Add clothes"
              onClick={addClothes}
              className="rounded-full px-5 text-base"
            >
              <Plus aria-hidden />
              <span>
                Add<span className="max-sm:hidden"> clothes</span>
              </span>
            </Button>
          </div>
        )}
        <div className="flex w-full gap-2 lg:w-auto lg:flex-2 lg:justify-end">
          <SearchField value={filters.q ?? ''} onSearch={(q) => setFilters({ q })} />
          <OccasionSelect
            selected={filters.occasion}
            onSelect={(occasion) => setFilters({ occasion })}
          />
        </div>
      </div>
      {!isArchive && !isFiltered && (
        <div className="mb-4 max-w-2xl">
          <WardrobeProgress />
        </div>
      )}
      <Tabs
        value={slot}
        onValueChange={(value) => setFilters({ slot: SLOTS.find((known) => known === value) })}
        className="gap-4"
      >
        <FilterBar filters={filters} onChange={setFilters} />
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p role="status" className="text-muted-foreground">
            {analysing > 0 && `Analysing ${analysing === 1 ? '1 photo' : `${analysing} photos`}…`}
          </p>
          {isFiltered && (
            <Button variant="link" onClick={clearFilters} className="h-11 px-0 text-base">
              Clear filters
            </Button>
          )}
        </div>
        <TabsContent value={slot} className="text-base">
          {isLoading ? (
            <ItemGridLoading />
          ) : list.isError && items.length === 0 ? (
            <div role="alert" className="max-w-md space-y-4 py-6">
              <h2 className="display text-4xl">We could not load your clothes</h2>
              <p className="text-muted-foreground">{list.error.message}</p>
              <Button size="lg" disabled={list.isFetching} onClick={() => void list.refetch()}>
                Try again
              </Button>
            </div>
          ) : isEmpty ? (
            <div className="space-y-2 py-10 text-center">
              <h2 className="display text-4xl">
                {isFiltered ? 'Nothing matches' : 'The archive is empty'}
              </h2>
              <p className="text-muted-foreground">
                {isFiltered
                  ? 'Try fewer filters or another word.'
                  : 'Archive clothes that you want to keep but not wear, such as things you have outgrown.'}
              </p>
            </div>
          ) : (
            <>
              <ItemGrid items={items} isStale={list.isPlaceholderData} />
              {list.hasNextPage && (
                <LoadMore
                  isLoading={list.isFetchingNextPage}
                  isPaused={list.isFetching || list.isFetchNextPageError}
                  error={list.isFetchNextPageError ? list.error.message : undefined}
                  onLoad={list.fetchNextPage}
                />
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
