import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Recommendation, WearLog } from '@wearcircle/shared';
import { toast } from 'sonner';
import { recommendationKeys } from '@/features/recommend/api';
import { itemKeys } from '@/features/wardrobe/api';
import { ApiError } from '@/lib/api-client';
import { useApiClient } from '@/lib/api-client-context';
import { removeWearLog, wearLogKeys } from '../api';

type Entry = Pick<WearLog, 'id' | 'recommendationId'>;

/** Takes "I'll wear this" back, from the outfit or from the history. */
export function useRemoveWearLog() {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: Entry) => {
      try {
        await removeWearLog(api, id);
      } catch (error) {
        // It is gone, which is what was asked for
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: (_, { id, recommendationId }) => {
      client.setQueryData<Recommendation>(
        recommendationKeys.detail(recommendationId),
        (current) =>
          current && {
            ...current,
            outfits: current.outfits.map((outfit) =>
              outfit.worn?.id === id ? { ...outfit, worn: null } : outfit,
            ),
          },
      );
      void client.invalidateQueries({ queryKey: wearLogKeys.list });
      void client.invalidateQueries({ queryKey: recommendationKeys.list });
      // How often the clothes were worn has changed. They are loaded again when somebody looks.
      void client.invalidateQueries({ queryKey: itemKeys.all, refetchType: 'none' });
    },
    onError: (error) => toast.error(error.message),
  });
}
