import type { Me } from '@wearcircle/shared';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useUpdateMe } from '@/features/settings/hooks/use-update-me';
import { ConsentField } from '../components/ConsentField';
import { useConsent } from '../use-consent';

/** Takes the place of a page until the user agrees to the current text. */
export function ConsentPage({ me }: { me: Me }) {
  const update = useUpdateMe();
  const consent = useConsent(me);
  const hasChanged = me.consent !== null;

  const goOn = () => {
    const patch = consent.take();
    if (!patch) return;
    update.mutate(patch, {
      // The page that was asked for appears, and the keyboard goes with it
      onSuccess: () => document.querySelector('main')?.focus({ preventScroll: true }),
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        goOn();
      }}
      className="max-w-xl space-y-6"
    >
      <h1 className="display text-5xl sm:text-6xl">
        {hasChanged ? 'Our privacy policy has changed' : 'Before you go on'}
      </h1>
      <ul className="list-disc space-y-1.5 pl-5 text-lg">
        <li>Cloudinary stores your photos. OpenAI reads them to describe the clothes.</li>
        <li>We use them to suggest outfits to you, and never sell them.</li>
        <li>You can download or delete everything at any time.</li>
      </ul>
      <ConsentField {...consent.field} />
      <Button
        type="submit"
        size="lg"
        disabled={update.isPending}
        className="h-12 rounded-full px-8 text-lg"
      >
        {update.isPending ? 'Saving…' : 'Continue'}
      </Button>
      <p className="text-muted-foreground">
        You do not agree? In{' '}
        <Link
          to="/app/profile"
          className="font-medium text-foreground underline underline-offset-4"
        >
          your profile
        </Link>{' '}
        you can download your data and delete your account.
      </p>
    </form>
  );
}
