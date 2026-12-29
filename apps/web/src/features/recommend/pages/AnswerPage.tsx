import { PencilLine } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { AdviceNote } from '../components/AdviceNote';
import { OccasionHeader } from '../components/OccasionHeader';
import { OutfitCard } from '../components/OutfitCard';
import { useRecommendation } from '../hooks/use-recommendation';
import { askAgainState, JUST_ASKED, RECOMMEND_PATH } from '../navigation';

export function AnswerPage() {
  const { recommendationId = '' } = useParams();
  const { state } = useLocation() as { state: unknown };
  const { data, error, isPending, isFetching, refetch } = useRecommendation(recommendationId);

  // 400 is an address that cannot be an answer
  if (error instanceof ApiError && [400, 404].includes(error.status)) {
    return (
      <div className="max-w-md space-y-4">
        <h1 className="display text-4xl">These outfit ideas are not here</h1>
        <p className="text-muted-foreground">The address may be wrong.</p>
        <Button asChild size="lg">
          <Link to={RECOMMEND_PATH}>Ask for new ones</Link>
        </Button>
      </div>
    );
  }

  if (isPending) {
    return (
      <div role="status" aria-label="Loading your outfits" className="space-y-6">
        <Skeleton className="h-56 w-full rounded-3xl sm:h-72" />
        <div className="grid gap-8 lg:grid-cols-3">
          <Skeleton className="aspect-4/5 w-full rounded-3xl" />
          <Skeleton className="hidden aspect-4/5 w-full rounded-3xl lg:block" />
          <Skeleton className="hidden aspect-4/5 w-full rounded-3xl lg:block" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div role="alert" className="max-w-md space-y-4">
        <h1 className="display text-4xl">We could not load your outfits</h1>
        <p className="text-muted-foreground">{error?.message}</p>
        <Button size="lg" disabled={isFetching} onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const { id, input, occasion, outfits, missingAdvice, engine } = data;
  return (
    <div className="space-y-6 lg:space-y-8">
      <OccasionHeader input={input} occasion={occasion} takesFocus={state === JUST_ASKED} />
      <Button asChild variant="secondary" className="h-11 rounded-full px-5 text-base">
        <Link to={RECOMMEND_PATH} state={askAgainState(input)} viewTransition>
          <PencilLine aria-hidden className="size-5" /> Change or ask again
        </Link>
      </Button>
      {outfits.length === 0 && (
        <h2 className="display text-4xl sm:text-5xl">Nothing you own is right for this yet</h2>
      )}
      {outfits.length > 0 && (
        <ol
          aria-label="Outfits, best first"
          className="grid gap-10 sm:max-w-md lg:max-w-none lg:grid-cols-3 lg:gap-6"
        >
          {outfits.map((outfit, index) => (
            <li key={index} className="min-w-0">
              <OutfitCard recommendationId={id} index={index} outfit={outfit} occasion={occasion} />
            </li>
          ))}
        </ol>
      )}
      {missingAdvice && <AdviceNote advice={missingAdvice} />}
      {engine.mode === 'fallback' && outfits.length > 0 && (
        <p className="max-w-2xl text-muted-foreground">
          Our AI stylist was not available, so WearCircle chose these by dress code, colours and
          season.
        </p>
      )}
    </div>
  );
}
