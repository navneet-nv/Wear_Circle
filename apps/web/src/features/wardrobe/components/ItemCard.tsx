import type { Item } from '@wearcircle/shared';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { FAILURE_LABELS, SLOT_LABELS } from '../labels';
import { FROM_GRID, itemPath } from '../navigation';
import { ClothesPhoto } from './ClothesPhoto';
import { FailedItemActions } from './FailedItemActions';

const MAX_DOTS = 4;

type ReadyTextProps = { id: string; attributes: NonNullable<Item['attributes']> };

function ReadyText({ id, attributes }: ReadyTextProps) {
  return (
    <div className="mt-2.5 space-y-1.5 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
      <p className="line-clamp-2 leading-snug font-semibold break-words">
        {/* The whole card is the link, but only the name is read out */}
        <Link
          to={itemPath(id)}
          state={FROM_GRID}
          viewTransition
          className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-3 focus-visible:after:outline-offset-4 focus-visible:after:outline-ring"
        >
          {attributes.name}
        </Link>
      </p>
      <div className="flex items-center justify-between gap-2">
        <Badge variant="secondary" className="h-6 px-2.5 pt-1">
          {SLOT_LABELS[attributes.slot].one}
        </Badge>
        <span aria-hidden className="flex -space-x-1">
          {attributes.colors.slice(0, MAX_DOTS).map(({ hex }, index) => (
            <span
              key={index}
              className="size-4 rounded-full border-2 border-background ring-1 ring-foreground/15"
              style={{ background: hex }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

/** One piece of clothing in the grid, whatever state its analysis is in. */
export function ItemCard({ item }: { item: Item }) {
  const { attributes, status } = item;
  const isAnalysing = status === 'processing';
  const hasFailed = status === 'failed';
  const isReady = !isAnalysing && !hasFailed;

  return (
    <li className="group relative min-w-0">
      <div
        className={cn(
          'relative aspect-4/5 overflow-hidden rounded-2xl bg-secondary',
          isAnalysing && 'photo-sweep',
        )}
      >
        <ClothesPhoto
          item={item}
          alt={attributes ? `Your photo of: ${attributes.name}` : 'Your photo'}
          sizes="(min-width: 80rem) 16vw, (min-width: 48rem) 25vw, 50vw"
          className={cn(
            'size-full',
            (isAnalysing || hasFailed) && 'opacity-60',
            isReady && 'transition-transform duration-300 motion-safe:group-hover:scale-103',
          )}
        />
      </div>
      {isAnalysing && <p className="mt-2.5 font-semibold text-muted-foreground">Analysing…</p>}
      {hasFailed && (
        <>
          <p className="mt-2.5 text-sm leading-snug font-medium text-destructive">
            {FAILURE_LABELS[item.failureReason ?? 'ai_error']}
          </p>
          <FailedItemActions itemId={item.id} />
        </>
      )}
      {isReady && attributes && <ReadyText id={item.id} attributes={attributes} />}
    </li>
  );
}
