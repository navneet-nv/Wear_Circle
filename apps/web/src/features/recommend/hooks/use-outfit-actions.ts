import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Outfit, Rating, Recommendation, Swap } from '@wearcircle/shared';
import { toast } from 'sonner';
import { wearLogKeys, wearOutfit } from '@/features/history/api';
import { useRemoveWearLog } from '@/features/history/hooks/use-remove-wear-log';
import { itemKeys } from '@/features/wardrobe/api';
import { useApiClient } from '@/lib/api-client-context';
import { findSwaps, rateOutfit, recommendationKeys, swapPiece } from '../api';

type OutfitAddress = { id: string; index: number };
const showError = (error: Error) => toast.error(error.message);

const withOutfit = (
  recommendation: Recommendation,
  index: number,
  change: Partial<Outfit>,
): Recommendation => ({
  ...recommendation,
  outfits: recommendation.outfits.map((outfit, current) =>
    current === index ? { ...outfit, ...change } : outfit,
  ),
});

/** Shows the thumb at once, and takes it back if saving fails. */
export function useRateOutfit({ id, index }: OutfitAddress) {
  const api = useApiClient();
  const client = useQueryClient();
  const key = recommendationKeys.detail(id);
  return useMutation({
    mutationFn: (value: Rating | null) => rateOutfit(api, id, { index, value }),
    onMutate: async (rating) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<Recommendation>(key);
      client.setQueryData<Recommendation>(
        key,
        (current) => current && withOutfit(current, index, { rating }),
      );
      return before?.outfits[index]?.rating ?? null;
    },
    onError: (error, _rating, before) => {
      client.setQueryData<Recommendation>(
        key,
        (current) => current && withOutfit(current, index, { rating: before ?? null }),
      );
      showError(error);
    },
  });
}

export function useWearOutfit({ id, index }: OutfitAddress) {
  const api = useApiClient();
  const client = useQueryClient();
  const undo = useRemoveWearLog();
  return useMutation({
    mutationFn: () => wearOutfit(api, { recommendationId: id, outfitIndex: index }),
    onSuccess: (log) => {
      const worn = { id: log.id, wornOn: log.wornOn };
      client.setQueryData<Recommendation>(
        recommendationKeys.detail(id),
        (current) => current && withOutfit(current, index, { worn }),
      );
      void client.invalidateQueries({ queryKey: wearLogKeys.list });
      void client.invalidateQueries({ queryKey: recommendationKeys.list });
      void client.invalidateQueries({ queryKey: itemKeys.all, refetchType: 'none' });
      toast.success('Saved. We won’t suggest it again too soon.', {
        action: { label: 'Undo', onClick: () => undo.mutate(log) },
      });
    },
    onError: showError,
  });
}

/** What can take the place of a piece. Asked for only while somebody is choosing. */
export function useSwapOptions({ id, index }: OutfitAddress, itemId: string | null) {
  const api = useApiClient();
  return useQuery({
    queryKey: recommendationKeys.swaps(id, index, itemId ?? ''),
    queryFn: ({ signal }) => findSwaps(api, { id, index, itemId: itemId ?? '' }, signal),
    enabled: itemId !== null,
    // The rest of the outfit or the wardrobe can have changed since
    staleTime: 0,
    gcTime: 0,
  });
}

export function useSwapPiece({ id, index }: OutfitAddress) {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (swap: Swap) => swapPiece(api, id, index, swap),
    onSuccess: (recommendation) => {
      client.setQueryData(recommendationKeys.detail(id), recommendation);
      void client.invalidateQueries({ queryKey: recommendationKeys.list });
    },
    onError: showError,
  });
}
