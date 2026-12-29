import { useQuery } from '@tanstack/react-query';
import { useApiClient } from '@/lib/api-client-context';
import { getRecommendation, recommendationKeys } from '../api';

export function useRecommendation(id: string) {
  const api = useApiClient();
  return useQuery({
    queryKey: recommendationKeys.detail(id),
    queryFn: ({ signal }) => getRecommendation(api, id, signal),
  });
}
