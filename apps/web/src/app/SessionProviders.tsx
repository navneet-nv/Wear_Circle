import { useAuth } from '@clerk/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createApiClient } from '@/lib/api-client';
import { ApiClientContext } from '@/lib/api-client-context';
import { forgetPhotos } from '@/lib/photo-cache';
import { createQueryClient } from '@/lib/query-client';

type Props = { apiUrl: string; children: ReactNode };

function SessionScope({ apiUrl, children }: Props) {
  const { getToken } = useAuth();
  const [queryClient] = useState(createQueryClient);
  const apiClient = useMemo(
    () => createApiClient({ baseUrl: apiUrl, getToken: () => getToken() }),
    [apiUrl, getToken],
  );

  return (
    <ApiClientContext value={apiClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiClientContext>
  );
}

/** The key gives each user a fresh cache, so nobody sees the previous user's data. */
export function SessionProviders(props: Props) {
  const { isLoaded, userId } = useAuth();

  // Photos on this device go when their owner goes: now, or while the app was closed
  useEffect(() => {
    if (isLoaded && !userId) void forgetPhotos();
    return () => {
      if (userId) void forgetPhotos();
    };
  }, [isLoaded, userId]);

  return <SessionScope key={userId ?? 'signed-out'} {...props} />;
}
