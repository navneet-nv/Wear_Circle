import { ClerkProvider } from '@clerk/react';
import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { Toaster } from '@/components/ui/sonner';
import { parseWebEnv } from '@/lib/env';
import { ConfigError } from './ConfigError';
import { SessionProviders } from './SessionProviders';

// Clerk's forms follow our theme, including dark mode, because these are live CSS variables
const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorBackground: 'var(--card)',
    colorForeground: 'var(--card-foreground)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorDanger: 'var(--destructive)',
    borderRadius: 'var(--radius)',
    fontFamily: 'var(--font-sans)',
  },
};

/** Everything that needs an account. Loaded on demand, so the public page stays light. */
export function AccountRoot() {
  const navigate = useNavigate();
  const [config] = useState(() => parseWebEnv(import.meta.env));
  if (!config.ok) return <ConfigError invalidKeys={config.invalidKeys} />;

  return (
    <ClerkProvider
      publishableKey={config.env.VITE_CLERK_PUBLISHABLE_KEY}
      appearance={CLERK_APPEARANCE}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/app"
      signUpFallbackRedirectUrl="/app"
      afterSignOutUrl="/"
      routerPush={(to) => void navigate(to)}
      routerReplace={(to) => void navigate(to, { replace: true })}
    >
      <SessionProviders apiUrl={config.env.VITE_API_URL}>
        <Outlet />
      </SessionProviders>
      {/* Above the navigation bar that phones have at the bottom */}
      <Toaster mobileOffset={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }} />
    </ClerkProvider>
  );
}
