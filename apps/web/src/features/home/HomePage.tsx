import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from './use-me';

export function HomePage() {
  const me = useMe();

  if (me.isPending) {
    return (
      <div role="status" aria-label="Loading your account" className="space-y-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-5 w-72" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <div role="alert" className="max-w-md space-y-4">
        <h1 className="text-2xl font-semibold">We could not load your account</h1>
        <p className="text-muted-foreground">{me.error.message}</p>
        <Button disabled={me.isFetching} onClick={() => void me.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold tracking-tight break-words">Hello, {me.data.name}</h1>
      <p className="text-muted-foreground">Your account is ready.</p>
    </div>
  );
}
