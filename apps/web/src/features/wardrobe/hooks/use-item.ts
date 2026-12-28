import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '@/lib/api-client-context';
import { getItem, itemKeys } from '../api';
import { loadedItems } from '../item-cache';
import { POLL_MS } from './use-analysis-polling';

export function useItem(id: string) {
  const api = useApiClient();
  const client = useQueryClient();
  return useQuery({
    queryKey: itemKeys.detail(id),
    queryFn: ({ signal }) => getItem(api, id, signal),
    // Coming from the wardrobe, the item is on screen at once and is checked in the background
    initialData: () => loadedItems(client).find((item) => item.id === id),
    initialDataUpdatedAt: 0,
    refetchInterval: ({ state }) => (state.data?.status === 'processing' ? POLL_MS : false),
  });
}
