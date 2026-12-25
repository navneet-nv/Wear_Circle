import { PrivacyPhoto } from './PrivacyPhoto';

const PROMISES = [
  {
    title: 'Never sold',
    detail: 'Your photos are used to give you outfits, and for nothing else.',
  },
  { title: 'Never training data', detail: 'They are never used to train public AI models.' },
  {
    title: 'No location',
    detail: 'The place, date and phone details inside a photo are removed before it is stored.',
  },
  { title: 'Yours to delete', detail: 'Delete your account and every photo goes with it.' },
];

export function PrivacyPromise({ moving }: { moving: boolean }) {
  return (
    <section className="privacy" aria-labelledby="privacy-heading">
      <h2 id="privacy-heading" className="display">
        Your photos are private
      </h2>
      <PrivacyPhoto moving={moving} />
      <dl>
        {PROMISES.map(({ title, detail }) => (
          <div key={title}>
            <dt className="display">{title}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
