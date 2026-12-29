import { dateInIndia, type Recommendation } from '@wearcircle/shared';
import { Check } from 'lucide-react';
import { Link } from 'react-router';
import { answerPath } from '@/features/recommend/navigation';
import { occasionTitle } from '@/features/recommend/occasion-view';
import { dayInWords, today } from '@/lib/days';
import { ItemStrip } from './ItemStrip';

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A question from the past. The whole row opens its answer. */
export function AskedRow({ recommendation }: { recommendation: Recommendation }) {
  const { id, input, occasion, outfits, createdAt } = recommendation;
  // What was worn says more than what was suggested first
  const worn = outfits.find((outfit) => outfit.worn !== null);
  const shown = worn ?? outfits[0];
  return (
    <li className="relative space-y-3 rounded-3xl bg-secondary p-4 transition-colors hover:bg-accent sm:p-5">
      <div>
        <p className="flex items-baseline justify-between gap-3">
          <Link
            to={answerPath(id)}
            viewTransition
            className="display min-w-0 text-3xl break-words outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:outline-3 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
          >
            {occasionTitle(occasion)}
          </Link>
          <span className="shrink-0 text-sm text-muted-foreground">
            {capitalise(dayInWords(dateInIndia(new Date(createdAt))))}
          </span>
        </p>
        <p className="line-clamp-2 leading-snug break-words text-muted-foreground">
          “{input.text}”
        </p>
      </div>
      {shown ? (
        <ItemStrip items={shown.items} />
      ) : (
        <p className="text-muted-foreground">Nothing in your wardrobe was right for this.</p>
      )}
      {worn?.worn && (
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Check aria-hidden className="size-4 text-primary" />
          {worn.worn.wornOn > today() ? 'Planned for' : 'Worn'} {dayInWords(worn.worn.wornOn)}
        </p>
      )}
    </li>
  );
}
