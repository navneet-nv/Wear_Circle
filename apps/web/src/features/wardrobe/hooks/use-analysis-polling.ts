import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, type ApiClient } from '@/lib/api-client';
import { useApiClient } from '@/lib/api-client-context';
import { getItem, itemKeys, listItems } from '../api';
import { loadedItems, refreshFilteredLists, removeItem, replaceItem } from '../item-cache';

export const POLL_MS = 3000;
const MAX_PAGE_SIZE = 60;

/** Updates the items whose analysis has finished. Returns how many are still being analysed. */
async function collectFinished(
  api: ApiClient,
  client: QueryClient,
  signal: AbortSignal,
): Promise<number> {
  // Read before asking: the answer says nothing about items that are added while it is on its way
  const waiting = new Set(
    loadedItems(client)
      .filter(({ status }) => status === 'processing')
      .map(({ id }) => id),
  );
  const { data } = await listItems(api, { status: 'processing', limit: MAX_PAGE_SIZE }, signal);
  const finished = [...waiting].filter((id) => !data.some((item) => item.id === id));

  await Promise.all(
    finished.map(async (id) => {
      try {
        replaceItem(client, await getItem(api, id, signal));
      } catch (error) {
        // Deleted on another device. After any other failure the next round tries again.
        if (error instanceof ApiError && error.status === 404) removeItem(client, id);
      }
    }),
  );
  if (finished.length > 0) refreshFilteredLists(client);
  return data.length;
}

/**
 * Asks only about items that are still being analysed. Loading the whole wardrobe again every few
 * seconds would use up the request limit when many pages are open.
 */
export function useAnalysisPolling(showsUnfinished: boolean): number {
  const api = useApiClient();
  const client = useQueryClient();
  const { data = 0 } = useQuery({
    queryKey: itemKeys.analysing,
    queryFn: ({ signal }) => collectFinished(api, client, signal),
    refetchInterval: ({ state }) => (showsUnfinished || state.data ? POLL_MS : false),
  });
  return data;
}
