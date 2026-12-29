import { useAuth } from '@clerk/react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/lib/api-client';
import { useApiClient } from '@/lib/api-client-context';

const isDeletedAlready = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'urn:wearwise:problem:account-deleted';

/** Closes the account, then signs out and shows what happens next. */
export function useDeleteAccount() {
  const api = useApiClient();
  const { signOut } = useAuth();
  return useMutation({
    mutationFn: async () => {
      try {
        await api.request('/me', { method: 'DELETE', schema: z.object({}) });
      } catch (error) {
        // An earlier try got through and only its answer was lost
        if (!isDeletedAlready(error)) throw error;
      }
      await signOut({ redirectUrl: '/delete-account?done' });
    },
    onError: (error) => toast.error(error.message),
  });
}
