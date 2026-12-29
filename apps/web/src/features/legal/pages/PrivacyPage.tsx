import { ITEM_RECOVERY_DAYS } from '@wearcircle/shared';
import { Link } from 'react-router';
import { ContactAddress } from '../components/ContactAddress';
import { LegalPage } from '../components/LegalPage';
import { LegalSection } from '../components/LegalSection';

/** Who else handles the data. Keep this in step with what the code really uses. */
const SERVICES = [
  {
    name: 'Clerk',
    task: 'signs you in',
    gets: 'your name, your email address and how you sign in',
    place: 'mainly the United States',
  },
  {
    name: 'Cloudinary',
    task: 'stores and shrinks photos',
    gets: 'the photos of your clothes',
    place: 'the United States',
  },
  {
    name: 'OpenAI',
    task: 'describes the clothes and chooses outfits',
    gets: 'the photos, what you write about an occasion, your style, and the descriptions of your clothes. Not your name or email address',
    place: 'mainly the United States',
  },
  {
    name: 'MongoDB Atlas',
    task: 'is our database',
    gets: 'everything in “What we store”, except the photos themselves',
    place: 'Singapore',
  },
  {
    name: 'Render',
    task: 'runs our server',
    gets: 'whatever passes through the server, and technical logs',
    place: 'Singapore',
  },
  {
    name: 'Vercel',
    task: 'delivers this website',
    gets: 'your IP address, like every website',
    place: 'worldwide',
  },
];

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy" isAgreement>
      <LegalSection title="In short">
        <ul>
          <li>We use your photos and texts to suggest outfits to you, and for nothing else.</li>
          <li>We never sell them, and they are not used to train public AI models.</li>
          <li>There are no ads and no trackers.</li>
          <li>You can download everything, and delete everything, yourself.</li>
        </ul>
      </LegalSection>

      <LegalSection title="What we store">
        <ul>
          <li>
            <strong>Your account:</strong> name, email address, and when you agreed to this text.
          </li>
          <li>
            <strong>Your profile:</strong> your style, colours you avoid, what you mostly wear, and
            your city if you tell us.
          </li>
          <li>
            <strong>Your clothes:</strong> the photos, their description, and what you add, such as
            the price or the shop. The place, date and phone details inside a photo are removed
            before it is stored.
          </li>
          <li>
            <strong>Your questions:</strong> what you write about an occasion, the outfits we
            suggested, your ratings and comments, and what you wore.
          </li>
          <li>
            <strong>Technical logs:</strong> which page of our server was called, when, and whether
            it worked. They hold no photos and none of your texts. We also count requests per IP
            address for a minute, to stop abuse.
          </li>
        </ul>
        <p>
          Clerk uses cookies to keep you signed in. On your device, the app also keeps small copies
          of your photos so that it opens faster. Signing out removes them.
        </p>
      </LegalSection>

      <LegalSection title="Who helps us">
        <p>These companies handle data for us, only to do the job named here:</p>
        <ul>
          {SERVICES.map(({ name, task, gets, place }) => (
            <li key={name}>
              <strong>{name}</strong> {task}. It gets {gets}. Location: {place}.
            </li>
          ))}
        </ul>
        <p>
          OpenAI does not train its models on what we send. It can keep a copy for up to 30 days to
          look for abuse, or longer if a law asks for it.
        </p>
      </LegalSection>

      <LegalSection title="Who can see your photos">
        <p>
          In WearCircle, only you. Each photo has a long, random address. Somebody who has the exact
          address could open the photo, so do not pass it on. The person who runs WearCircle can
          reach stored data to repair a problem, and does so only then.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <ul>
          <li>Your data stays as long as you have an account.</li>
          <li>
            A piece of clothing that you delete can be brought back for {ITEM_RECOVERY_DAYS} days.
            After that, it and its photo are removed for good.
          </li>
          <li>
            If you delete your account, it closes at once, and we remove your photos and data within
            a few hours. Temporary copies on our server are gone after 24 hours at the latest.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          India’s Digital Personal Data Protection Act gives you these rights. We offer them to
          everybody:
        </p>
        <ul>
          <li>
            <strong>See and take along:</strong> “Download my data” in your profile.
          </li>
          <li>
            <strong>Correct:</strong> you can change your profile and every piece of clothing.
          </li>
          <li>
            <strong>Delete, and take back your consent:</strong> “Delete my account” in your
            profile. <Link to="/delete-account">How it works</Link>.
          </li>
          <li>
            <strong>Complain or ask:</strong> write to <ContactAddress />. You can also name a
            person there who may use these rights for you if you die or cannot do it yourself. If
            our answer does not help, you can turn to the Data Protection Board of India.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Age">
        <p>
          WearCircle is for people aged 18 and over. If a younger person has an account, write to us
          and we will delete it.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          If this text changes in a way that matters to you, the app shows it to you and asks again
          before you go on.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
