import { ClerkFailed, useAuth } from '@clerk/react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useOnline } from '@/hooks/use-online';

/** Shows the page only when signed in; otherwise goes to sign-in and comes back afterwards. */
export function RequireAuth() {
  const { isLoaded, isSignedIn } = useAuth();
  const { pathname, search } = useLocation();
  const isOnline = useOnline();

  if (isSignedIn) return <Outlet />;
  if (isLoaded) {
    const params = new URLSearchParams({ redirect_url: `${pathname}${search}` });
    return <Navigate to={`/sign-in?${params.toString()}`} replace />;
  }
  if (!isOnline) {
    // The installed app opens without a connection, but sign-in cannot
    return (
      <div role="alert" className="space-y-2 p-6">
        <h1 className="display text-4xl">You are offline</h1>
        <p>WearCircle needs a connection to open your wardrobe. It continues when you are back.</p>
      </div>
    );
  }
  return (
    <>
      <div role="status" aria-label="Checking your session" className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full max-w-xl" />
      </div>
      <ClerkFailed>
        <div role="alert" className="space-y-4 p-6">
          <p>We could not check your session. Check your connection and try again.</p>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </div>
      </ClerkFailed>
    </>
  );
}
