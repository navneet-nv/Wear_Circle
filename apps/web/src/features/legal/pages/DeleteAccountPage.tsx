import { ITEM_RECOVERY_DAYS } from '@wearcircle/shared';
import { Link, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { ContactAddress } from '../components/ContactAddress';
import { LegalPage } from '../components/LegalPage';
import { LegalSection } from '../components/LegalSection';

/** Explains how to delete an account, and confirms it afterwards. Google Play asks for this page. */
export function DeleteAccountPage() {
  const [params] = useSearchParams();
  if (params.has('done')) {
    return (
      <LegalPage title="Your account is closed">
        <LegalSection title="What happens now">
          <p>
            We are removing your photos and everything else. This takes a few minutes, and you do
            not have to do anything. Temporary copies on our server are gone after 24 hours at the
            latest.
          </p>
          <p>Thank you for trying WearCircle. You are welcome back at any time.</p>
        </LegalSection>
      </LegalPage>
    );
  }
  return (
    <LegalPage title="Delete your WearCircle account">
      <LegalSection title="How to do it">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Open your profile in WearCircle and sign in if it asks you to.</li>
          <li>Choose “Delete my account” at the bottom.</li>
          <li>Type DELETE to confirm.</li>
        </ol>
        <Button asChild size="lg" className="mt-2 h-12 rounded-full px-6 text-lg">
          <Link to="/app/profile">Open your profile</Link>
        </Button>
        <p>
          You cannot sign in any more? Write to <ContactAddress /> from the email address of your
          account, and we will delete it for you.
        </p>
      </LegalSection>

      <LegalSection title="What is deleted">
        <p>
          Everything: your photos, clothes, questions, outfits, ratings, history, profile and
          sign-in. The account closes at once, and the rest is removed within a few hours. Nobody
          can bring it back, so download your data first if you want to keep it.
        </p>
      </LegalSection>

      <LegalSection title="Only a few pieces?">
        <p>
          You can also delete single pieces of clothing and keep your account. Open the piece and
          choose “Delete”. It is removed for good after {ITEM_RECOVERY_DAYS} days.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
