import { zodResolver } from '@hookform/resolvers/zod';
import { wardrobeGap, type RecommendRequest } from '@wearcircle/shared';
import { FormProvider, useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { Garment } from '@/garments/Garment';
import { useItemSummary } from '@/features/wardrobe/hooks/use-item-summary';
import { AskFormSchema, describeIssue, toFormValues, type AskFormValues } from '../ask-form';
import { AskForm } from '../components/AskForm';
import { WaitingSteps } from '../components/WaitingSteps';
import { WardrobeGate } from '../components/WardrobeGate';
import { useAsk } from '../hooks/use-ask';
import { answerPath, inputFromState, JUST_ASKED } from '../navigation';

/** A 4xx, such as the daily limit, gives the same answer again. */
const isRefusal = ({ status }: ApiError) => status >= 400 && status < 500;

export function RecommendPage() {
  const { state } = useLocation() as { state: unknown };
  const navigate = useNavigate();
  const summary = useItemSummary();
  const ask = useAsk();
  // Lives here and not in the form, so that a failed try brings back what was typed
  const form = useForm<AskFormValues, unknown, RecommendRequest>({
    resolver: zodResolver(AskFormSchema, { error: describeIssue }),
    defaultValues: toFormValues(inputFromState(state)),
  });

  const submit = form.handleSubmit((input) => {
    ask.mutate(input, {
      // Only if the page is still open: nobody is pulled away from where they went meanwhile
      onSuccess: ({ id }) => void navigate(answerPath(id), { state: JUST_ASKED }),
      // It can be the wardrobe that changed
      onError: () => void summary.refetch(),
    });
  });

  if (ask.isPending || ask.isSuccess) return <WaitingSteps itemCount={summary.data?.total} />;

  if (summary.isPending) {
    return (
      <div role="status" aria-label="Loading" className="max-w-2xl space-y-6">
        <Skeleton className="h-14 w-4/5 rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (!summary.data) {
    return (
      <div role="alert" className="max-w-md space-y-4">
        <h1 className="display text-4xl">We could not look into your wardrobe</h1>
        <p className="text-muted-foreground">{summary.error?.message}</p>
        <Button size="lg" disabled={summary.isFetching} onClick={() => void summary.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const gap = wardrobeGap(summary.data.slots);
  if (gap) return <WardrobeGate gap={gap} />;
  return (
    <FormProvider {...form}>
      <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,42rem)_1fr]">
        <AskForm
          onSubmit={() => void submit()}
          error={ask.error?.message ?? null}
          canRetry={ask.error instanceof ApiError && !isRefusal(ask.error)}
        />
        <div aria-hidden className="hidden items-end justify-center pt-6 xl:flex">
          <Garment name="anarkali" color="#12805a" trim="#f2c14e" className="h-112 -rotate-3" />
          <Garment name="juttis" color="#7c1030" trim="#eab84f" className="-ml-10 h-28 rotate-6" />
        </div>
      </div>
    </FormProvider>
  );
}
