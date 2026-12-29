import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { ClothPanel } from '@/cloth/ClothPanel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { InstallCard } from '@/features/install/components/InstallCard';
import { WardrobeProgress } from '@/features/wardrobe/components/WardrobeProgress';
import { Garment } from '@/garments/Garment';
import { clothForHour } from './cloth-for-hour';
import { useMe } from './use-me';

export function HomePage() {
  const me = useMe();
  const [cloth] = useState(() => clothForHour(new Date().getHours()));

  if (me.isPending) {
    return (
      <div role="status" aria-label="Loading your account" className="space-y-4">
        <Skeleton className="h-72 w-full rounded-3xl" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <div role="alert" className="max-w-md space-y-4">
        <h1 className="display text-4xl">We could not load your account</h1>
        <p className="text-muted-foreground">{me.error.message}</p>
        <Button size="lg" disabled={me.isFetching} onClick={() => void me.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  // Once, after the first sign-in. Links to other pages work without it.
  if (!me.data.onboardingCompletedAt) return <Navigate to="/app/welcome" replace />;

  return (
    <div className="space-y-4">
      <ClothPanel
        cloth={cloth}
        className="flex min-h-72 flex-col justify-end rounded-3xl p-6 sm:min-h-96 sm:p-10"
      >
        <div data-calm className="max-w-2xl">
          <h1 className="display text-6xl break-words sm:text-8xl">Hello, {me.data.name}</h1>
          <p className="mt-3 text-lg font-medium">Where are you going today?</p>
        </div>
      </ClothPanel>
      <WardrobeProgress />
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
        <HomeLink to="/app/wardrobe" title="Wardrobe" detail="Everything you own, in one place">
          <Garment name="kurta" color="#d6186c" trim="#ffd35c" className="h-36" />
          <Garment
            name="jeans"
            color="#3c5f9e"
            trim="#f08a3c"
            className="hidden h-36 @min-[22rem]:block"
          />
        </HomeLink>
        <HomeLink to="/app/recommend" title="Get an outfit" detail="Say where you are going">
          <Garment name="blazer" color="#24335f" className="h-32" />
          <Garment
            name="oxfords"
            color="#6b3a22"
            trim="#c08a5e"
            className="hidden h-20 @min-[22rem]:block"
          />
        </HomeLink>
      </div>
      <InstallCard />
    </div>
  );
}

type HomeLinkProps = { to: string; title: string; detail: string; children: React.ReactNode };

function HomeLink({ to, title, detail, children }: HomeLinkProps) {
  return (
    <Link
      to={to}
      viewTransition
      className="group @container flex min-h-52 items-end justify-between gap-3 overflow-hidden rounded-3xl bg-secondary p-6 outline-offset-2 transition-colors hover:bg-accent focus-visible:outline-3 focus-visible:outline-ring"
    >
      <span>
        <span className="display flex items-center gap-2 text-4xl">
          {title}
          <ArrowRight
            aria-hidden
            className="size-6 shrink-0 transition-transform group-hover:translate-x-1.5"
          />
        </span>
        <span className="mt-1 block text-muted-foreground">{detail}</span>
      </span>
      <span className="flex shrink-0 items-end gap-1 transition-transform duration-500 group-hover:-rotate-3">
        {children}
      </span>
    </Link>
  );
}
