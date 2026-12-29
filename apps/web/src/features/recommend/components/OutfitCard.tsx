import type { Outfit, ParsedOccasion } from '@wearcircle/shared';
import { useId } from 'react';
import { scoreRows } from '../score-view';
import { OutfitActions } from './OutfitActions';
import { OutfitPhotos } from './OutfitPhotos';
import { WhyItWorks } from './WhyItWorks';

type Props = {
  recommendationId: string;
  index: number;
  outfit: Outfit;
  occasion: ParsedOccasion;
};

export function OutfitCard({ recommendationId, index, outfit, occasion }: Props) {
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
        <OutfitActions recommendationId={recommendationId} index={index} outfit={outfit} />
        <WhyItWorks rows={scoreRows(outfit, occasion)} />
      </div>
    </article>
  );
}
