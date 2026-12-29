import { Link } from 'react-router';
import { ContactAddress } from '../components/ContactAddress';
import { LegalPage } from '../components/LegalPage';
import { LegalSection } from '../components/LegalSection';

export function TermsPage() {
  return (
    <LegalPage title="Terms" isAgreement>
      <LegalSection title="What WearCircle is">
        <p>
          WearCircle suggests outfits from photos of clothes you own. It is free, for personal use,
          and for people aged 18 and over.
        </p>
      </LegalSection>

      <LegalSection title="Your photos stay yours">
        <p>
          You allow us to store, resize and analyse them, only to run WearCircle for you. This ends
          when you delete them. The <Link to="/privacy">privacy page</Link> says who helps us.
        </p>
      </LegalSection>

      <LegalSection title="What we ask of you">
        <ul>
          <li>Upload photos of clothes that you may photograph. Leave other people out of them.</li>
          <li>Nothing illegal, and no nudity.</li>
          <li>One account for each person. Keep your sign-in to yourself.</li>
          <li>Do not attack or overload the service, and do not copy it with a robot.</li>
        </ul>
        <p>If somebody breaks these rules, we can close the account.</p>
      </LegalSection>

      <LegalSection title="What you can expect">
        <p>
          An AI describes the clothes and helps to choose them. It makes mistakes, so see the
          outfits as ideas and decide for yourself. We work hard to keep WearCircle running, but we
          cannot promise that it always works or that nothing gets lost. Keep your own copy of
          photos that matter to you.
        </p>
        <p>
          We can change WearCircle or end it. If we end it, you hear about it in the app first and
          have time to download your data.
        </p>
      </LegalSection>

      <LegalSection title="Liability">
        <p>
          WearCircle is free and comes as it is. As far as the law allows, we are not liable for
          damage from using it. This does not limit rights that the law gives you in any case.
        </p>
      </LegalSection>

      <LegalSection title="Law and contact">
        <p>
          The law of India applies. Questions go to <ContactAddress />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
