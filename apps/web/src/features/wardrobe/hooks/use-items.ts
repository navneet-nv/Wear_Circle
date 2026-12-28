import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useApiClient } from '@/lib/api-client-context';
import { itemKeys, listItems, type ItemFilters } from '../api';

/** The wardrobe, newest first, loaded page by page. */
export function useItems(filters: ItemFilters) {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: itemKeys.list(filters),
    queryFn: ({ pageParam, signal }) =>
      listItems(api, { ...filters, ...(pageParam && { cursor: pageParam }) }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    // Changing a filter keeps the old photos in place, dimmed, until the new ones are here
    placeholderData: keepPreviousData,
  });
}
