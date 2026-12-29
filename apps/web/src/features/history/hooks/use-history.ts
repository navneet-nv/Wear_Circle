import { useInfiniteQuery } from '@tanstack/react-query';
import { listRecommendations, recommendationKeys } from '@/features/recommend/api';
import { useApiClient } from '@/lib/api-client-context';
import { listWearLogs, wearLogKeys } from '../api';

const pages = {
  initialPageParam: null as string | null,
  getNextPageParam: ({ nextCursor }: { nextCursor: string | null }) => nextCursor,
  // Every visit shows the latest, because the answers and the outfits change it elsewhere
  staleTime: 0,
};

/** Every question that was asked, latest first. */
export function useAsked() {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: recommendationKeys.list,
    queryFn: ({ pageParam, signal }) => listRecommendations(api, pageParam, signal),
    ...pages,
  });
}

/** Everything that was worn or is planned, latest day first. */
export function useWorn() {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: wearLogKeys.list,
    queryFn: ({ pageParam, signal }) => listWearLogs(api, pageParam, signal),
    ...pages,
  });
}
