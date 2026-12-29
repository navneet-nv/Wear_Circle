import type { Outfit, ParsedOccasion } from '@wearwise/shared';
import { useId } from 'react';
import { scoreRows } from '../score-view';
import { OutfitPhotos } from './OutfitPhotos';
import { WhyItWorks } from './WhyItWorks';

type Props = { outfit: Outfit; occasion: ParsedOccasion };

export function OutfitCard({ outfit, occasion }: Props) {
  const titleId = useId();
  return (
    <article aria-labelledby={titleId} className="min-w-0 space-y-3">
      <OutfitPhotos items={outfit.items} />
      <div className="space-y-2">
        <h2 id={titleId} className="display text-4xl break-words">
          {outfit.title}
        </h2>
        <p className="leading-relaxed">{outfit.reason}</p>
        {!outfit.isComplete && (
          <p className="text-muted-foreground">
            Something from this outfit is no longer in your wardrobe.
          </p>
        )}
        <WhyItWorks rows={scoreRows(outfit, occasion)} />
      </div>
    </article>
  );
}
