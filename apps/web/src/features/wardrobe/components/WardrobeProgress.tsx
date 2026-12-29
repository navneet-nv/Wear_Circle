import { missingPieces, listWords } from '@wearcircle/shared';
import { Sparkles } from 'lucide-react';
import { useItemSummary } from '../hooks/use-item-summary';

// A top, a bottom and shoes. A one-piece counts for the first two.
const PIECES_NEEDED = 3;

/** How far the wardrobe is from its first outfit. Nothing once it is there, or not known. */
export function WardrobeProgress() {
  const { data } = useItemSummary();
  if (!data) return null;
  const missing = missingPieces(data.slots);
  if (missing.length === 0) return null;

  const done = PIECES_NEEDED - missing.length;
  return (
    <section aria-label="Your progress" className="space-y-3 rounded-3xl bg-secondary p-5">
      <p className="flex gap-3 text-lg leading-snug">
        <Sparkles aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
        <span>
          <strong className="font-semibold">
            {missing.length === 1 ? '1 more item unlocks' : `${missing.length} more items unlock`}{' '}
            outfit ideas.
          </strong>{' '}
          You still need {listWords(missing)}.
        </span>
      </p>
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: PIECES_NEEDED }, (_, index) => (
          <span
            key={index}
            className={`h-2 flex-1 rounded-full ${index < done ? 'bg-primary' : 'bg-border'}`}
          />
        ))}
      </div>
    </section>
  );
}
