import { CONTACT_EMAIL } from '../contact';

export function ContactAddress() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  );
}
