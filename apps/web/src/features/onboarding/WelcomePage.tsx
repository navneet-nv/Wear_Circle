import { zodResolver } from '@hookform/resolvers/zod';
import type { Me, UpdateMe } from '@wearcircle/shared';
import { Plus } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { ClothPanel } from '@/cloth/ClothPanel';
import type { ClothName } from '@/cloth/cloths';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/features/home/use-me';
import { ConsentField } from '@/features/legal/components/ConsentField';
import { useConsent } from '@/features/legal/use-consent';
import { AboutFields } from '@/features/settings/components/AboutFields';
import { StyleFields } from '@/features/settings/components/StyleFields';
import { useUpdateMe } from '@/features/settings/hooks/use-update-me';
import {
  describeProfileIssue,
  ProfileFormSchema,
  toProfileValues,
  type ProfileFormValues,
} from '@/features/settings/profile-form';
import { PhotoTips } from '@/features/wardrobe/components/PhotoTips';
import { useOpenUploads } from '@/features/wardrobe/hooks/use-open-uploads';
import { WARDROBE_PATH } from '@/features/wardrobe/navigation';

const STEPS: { cloth: ClothName; title: string }[] = [
  { cloth: 'haldi', title: 'Welcome to WearCircle' },
  { cloth: 'mehndi', title: 'What is your style?' },
  { cloth: 'reception', title: 'Add your first clothes' },
];

/**
 * Three short steps after the first sign-in. Each one is saved, and all of them can be skipped, but
 * nobody gets past the first one without agreeing to the privacy policy.
 */
export function WelcomePage() {
  const me = useMe();
  if (me.isPending) {
    return (
      <div role="status" aria-label="Loading" className="max-w-2xl space-y-5">
        <Skeleton className="h-48 w-full rounded-3xl" />
        <Skeleton className="h-40 w-full rounded-3xl" />
      </div>
    );
  }
  if (!me.data) {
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
  return <Steps me={me.data} />;
}

function Steps({ me }: { me: Me }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const update = useUpdateMe();
  const openUploads = useOpenUploads();
  const consent = useConsent(me);
  const form = useForm<ProfileFormValues, unknown, UpdateMe>({
    resolver: zodResolver(ProfileFormSchema, { error: describeProfileIssue }),
    defaultValues: toProfileValues(me),
  });

  // In the address, so that reloading and "Back" stay at the same step
  const asked = Math.min(STEPS.length, Math.max(1, Number(params.get('step')) || 1));
  const number = consent.isNeeded ? 1 : asked;
  const { cloth, title } = STEPS[number - 1] ?? { cloth: 'haldi', title: '' };
  const goTo = (step: number) => void setParams({ step: String(step) });

  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(number);
  useLayoutEffect(() => {
    if (shownStep.current === number) return;
    shownStep.current = number;
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [number]);

  const saveAndContinue = form.handleSubmit((patch) => {
    const agreement = consent.take();
    if (agreement) update.mutate({ ...patch, ...agreement }, { onSuccess: () => goTo(number + 1) });
  });
  const finish = (path: string) => {
    const agreement = consent.take();
    if (!agreement) return;
    update.mutate(
      { onboardingCompleted: true, ...agreement },
      { onSuccess: () => void navigate(path, { replace: true }) },
    );
  };
  const addPhotos = () => {
    openUploads();
    // Whoever has come this far does not have to see the steps again
    if (!me.onboardingCompletedAt) update.mutate({ onboardingCompleted: true });
  };

  const isLast = number === STEPS.length;
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
      <ClothPanel
        cloth={cloth}
        className="flex min-h-44 flex-col justify-end rounded-3xl p-5 sm:p-8 lg:sticky lg:top-4 lg:min-h-[calc(100dvh-7rem)]"
      >
        <div data-calm className="max-w-xl space-y-1">
          <p className="font-semibold">
            Step {number} of {STEPS.length}
          </p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="display text-5xl outline-none sm:text-7xl lg:text-8xl"
          >
            {title}
          </h1>
        </div>
      </ClothPanel>
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!isLast) void saveAndContinue();
          }}
          className="max-w-xl space-y-7 lg:py-6"
        >
          {number === 1 && (
            <>
              <AboutFields />
              {consent.isNeeded && <ConsentField {...consent.field} />}
            </>
          )}
          {number === 2 && <StyleFields />}
          {isLast && (
            <>
              <p className="text-lg">
                Take a photo of each piece. WearCircle works out what it is. A top, a bottom and a
                pair of shoes are enough for the first outfit.
              </p>
              <Button
                type="button"
                size="lg"
                onClick={addPhotos}
                className="h-12 w-full rounded-full px-6 text-lg sm:w-auto"
              >
                <Plus aria-hidden className="size-5" /> Add clothes
              </Button>
              <PhotoTips />
            </>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {isLast ? (
              <Button
                type="button"
                size="lg"
                variant="secondary"
                disabled={update.isPending}
                onClick={() => finish(WARDROBE_PATH)}
                className="h-12 rounded-full px-6 text-lg"
              >
                Go to your wardrobe
              </Button>
            ) : (
              <Button
                type="submit"
                size="lg"
                disabled={update.isPending}
                className="h-12 rounded-full px-8 text-lg"
              >
                {update.isPending ? 'Saving…' : 'Continue'}
              </Button>
            )}
            {number > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => goTo(number - 1)}
                className="h-12 rounded-full px-5 text-base"
              >
                Back
              </Button>
            )}
            {!isLast && (
              <Button
                type="button"
                variant="ghost"
                disabled={update.isPending}
                onClick={() => finish('/app')}
                className="h-12 rounded-full px-5 text-base text-muted-foreground"
              >
                Skip for now
              </Button>
            )}
          </div>
        </form>
      </FormProvider>
    </div>
  );
}
