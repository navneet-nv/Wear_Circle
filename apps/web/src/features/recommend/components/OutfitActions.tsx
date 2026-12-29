import type { Outfit, Rating } from '@wearcircle/shared';
import { Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useRemoveWearLog } from '@/features/history/hooks/use-remove-wear-log';
import { dayInWords, today } from '@/lib/days';
import { cn } from '@/lib/utils';
import { useRateOutfit, useWearOutfit } from '../hooks/use-outfit-actions';
import { SwapSheet } from './SwapSheet';

const THUMBS = [
  { value: 1, label: 'I like this outfit', icon: ThumbsUp },
  { value: -1, label: 'I don’t like this outfit', icon: ThumbsDown },
] as const satisfies { value: Rating; label: string; icon: typeof ThumbsUp }[];

type Props = { recommendationId: string; index: number; outfit: Outfit };

/** What one can do with an outfit. Without all of its pieces it can only be rated. */
export function OutfitActions({ recommendationId, index, outfit }: Props) {
  const address = { id: recommendationId, index };
  const rate = useRateOutfit(address);
  const wear = useWearOutfit(address);
  const undo = useRemoveWearLog();
  const { worn, rating, isComplete } = outfit;
  // An outfit that was worn some time ago can be worn again, and changed
  const isWorn = worn !== null && worn.wornOn >= today();

  // "I'll wear this" and "Undo" take each other's place. The keyboard goes along with them.
  const actionRef = useRef<HTMLButtonElement>(null);
  const wasWorn = useRef(isWorn);
  useLayoutEffect(() => {
    if (wasWorn.current === isWorn) return;
    wasWorn.current = isWorn;
    if (document.activeElement === document.body) actionRef.current?.focus();
  }, [isWorn]);

  return (
    <div className="space-y-1">
      <div className="flex min-h-11 items-center gap-2">
        {isWorn ? (
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 leading-snug font-medium">
            <Check aria-hidden className="size-5 shrink-0 text-primary" />
            <span className="pt-0.5">You’re wearing this {dayInWords(worn.wornOn)}</span>
            <Button
              ref={actionRef}
              variant="link"
              disabled={undo.isPending}
              onClick={() => undo.mutate({ id: worn.id, recommendationId })}
              className="h-11 px-1 text-base"
            >
              Undo
            </Button>
          </p>
        ) : (
          isComplete && (
            <Button
              ref={actionRef}
              disabled={wear.isPending}
              onClick={() => wear.mutate()}
              className="h-11 flex-1 rounded-full px-5 text-base"
            >
              {worn ? 'Wear it again' : 'I’ll wear this'}
            </Button>
          )
        )}
        {THUMBS.map(({ value, label, icon: Icon }) => {
          const isChosen = rating === value;
          return (
            <Button
              key={value}
              variant="secondary"
              aria-label={label}
              aria-pressed={isChosen}
              onClick={() => rate.mutate(isChosen ? null : value)}
              className={cn(
                'size-11 shrink-0 rounded-full',
                isChosen && 'bg-accent text-accent-foreground ring-2 ring-primary',
              )}
            >
              <Icon aria-hidden className={cn('size-5', isChosen && 'fill-current')} />
            </Button>
          );
        })}
      </div>
      {worn && !isWorn && <p className="text-muted-foreground">Worn {dayInWords(worn.wornOn)}</p>}
      {isComplete && !isWorn && <SwapSheet {...address} outfit={outfit} />}
    </div>
  );
}
