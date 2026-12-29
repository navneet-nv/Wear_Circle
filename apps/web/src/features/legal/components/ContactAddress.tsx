import { CONTACT_EMAIL } from '../contact';

export function ContactAddress() {
  if (!CONTACT_EMAIL) return <strong>[contact address: follows before launch]</strong>;
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  );
}
