import { useQuery } from '@tanstack/react-query';
import { MeSchema } from '@wearcircle/shared';
import { useApiClient } from '@/lib/api-client-context';

export const ME_KEY = ['me'] as const;

export function useMe() {
  const api = useApiClient();
  return useQuery({
    queryKey: ME_KEY,
    queryFn: ({ signal }) => api.request('/me', { schema: MeSchema, signal }),
  });
}
