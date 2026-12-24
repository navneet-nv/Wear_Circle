import { useQuery } from '@tanstack/react-query';
import { MeSchema } from '@wearwise/shared';
import { useApiClient } from '@/lib/api-client-context';

export function useMe() {
  const api = useApiClient();
  return useQuery({
    queryKey: ['me'],
    queryFn: ({ signal }) => api.request('/me', { schema: MeSchema, signal }),
  });
}
