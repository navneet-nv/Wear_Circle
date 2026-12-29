import { Lightbulb } from 'lucide-react';
import { Link } from 'react-router';
import { WARDROBE_PATH } from '@/features/wardrobe/navigation';

/** What the wardrobe lacks for this occasion. A hint, not an error. */
export function AdviceNote({ advice }: { advice: string }) {
  return (
    <aside className="flex max-w-2xl gap-3 rounded-3xl bg-secondary p-5">
      <Lightbulb aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" />
      <div>
        <p className="text-lg leading-snug">{advice}</p>
        <Link
          to={WARDROBE_PATH}
          viewTransition
          className="inline-flex min-h-11 items-center rounded font-medium text-primary underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-ring"
        >
          Add clothes
        </Link>
      </div>
    </aside>
  );
}
