import { ClerkFailed, useAuth } from '@clerk/react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** Shows the page only when signed in; otherwise goes to sign-in and comes back afterwards. */
export function RequireAuth() {
  const { isLoaded, isSignedIn } = useAuth();
  const { pathname, search } = useLocation();

  if (isSignedIn) return <Outlet />;
  if (isLoaded) {
    const params = new URLSearchParams({ redirect_url: `${pathname}${search}` });
    return <Navigate to={`/sign-in?${params.toString()}`} replace />;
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
