import { useAuth } from '@clerk/react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { z } from 'zod';
import { ApiError } from '@/lib/api-client';
import { useApiClient } from '@/lib/api-client-context';
import { openFresh } from '@/lib/open-fresh';

const GOODBYE = '/delete-account?done';

const isDeletedAlready = (error: unknown) =>
  error instanceof ApiError && error.problem?.type === 'urn:wearcircle:problem:account-deleted';

/** Closes the account, signs out, and shows what happens next. */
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
      try {
        await signOut({ redirectUrl: GOODBYE });
      } finally {
        // Not through the router: the page below sends whoever is signed out to sign-in, and the two
        // would race. Also when signing out failed, because the account is closed either way.
        openFresh(GOODBYE);
      }
    },
    onError: (error) => toast.error(error.message),
  });
}
