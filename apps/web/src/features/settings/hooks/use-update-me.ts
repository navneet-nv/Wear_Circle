import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MeSchema, type UpdateMe } from '@wearcircle/shared';
import { toast } from 'sonner';
import { ME_KEY } from '@/features/home/use-me';
import { useApiClient } from '@/lib/api-client-context';

export function useUpdateMe() {
  const api = useApiClient();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateMe) =>
      api.request('/me', { method: 'PATCH', body: patch, schema: MeSchema }),
    onSuccess: (me) => client.setQueryData(ME_KEY, me),
    onError: (error) => toast.error(error.message),
  });
}
