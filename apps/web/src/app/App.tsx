import { ClerkProvider } from '@clerk/react';
import { useState } from 'react';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from '@/components/ui/sonner';
import type { WebEnv } from '@/lib/env';
import { createRouter } from './router';
import { SessionProviders } from './SessionProviders';

export function App({ env }: { env: WebEnv }) {
  const [router] = useState(createRouter);

  return (
    <ClerkProvider
      publishableKey={env.VITE_CLERK_PUBLISHABLE_KEY}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/app"
      signUpFallbackRedirectUrl="/app"
      afterSignOutUrl="/"
      routerPush={(to) => void router.navigate(to)}
      routerReplace={(to) => void router.navigate(to, { replace: true })}
    >
      <SessionProviders apiUrl={env.VITE_API_URL}>
        <RouterProvider router={router} />
      </SessionProviders>
      <Toaster />
    </ClerkProvider>
  );
}
