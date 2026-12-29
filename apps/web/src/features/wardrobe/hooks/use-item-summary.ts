import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '@/lib/api-client-context';
import { getItemSummary, itemKeys } from '../api';

/** How many items can be worn now. Asked again on every visit, because uploads change it. */
export function useItemSummary() {
  const api = useApiClient();
  return useQuery({
    queryKey: itemKeys.summary,
    queryFn: ({ signal }) => getItemSummary(api, signal),
    staleTime: 0,
  });
}
