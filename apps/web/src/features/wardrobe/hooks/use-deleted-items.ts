import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '@/lib/api-client-context';
import { itemKeys, listDeletedItems } from '../api';

/** Everything that can still be restored, latest first. */
export function useDeletedItems() {
  const api = useApiClient();
  return useQuery({
    queryKey: itemKeys.deleted,
    queryFn: ({ signal }) => listDeletedItems(api, signal),
  });
}
