import type { Item } from '@wearwise/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { FAILURE_LABELS, SLOT_LABELS } from '../labels';
import { FailedItemActions } from './FailedItemActions';

const MAX_DOTS = 4;

function ReadyText({ attributes }: { attributes: NonNullable<Item['attributes']> }) {
  return (
    <div className="mt-2.5 space-y-1.5 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in">
      <p className="line-clamp-2 leading-snug font-semibold break-words">{attributes.name}</p>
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
  const { attributes, status, thumbUrl } = item;
  const isAnalysing = status === 'processing';
  const hasFailed = status === 'failed';

  return (
    <li className="min-w-0">
      <div
        className={cn(
          'relative aspect-4/5 overflow-hidden rounded-2xl bg-secondary',
          isAnalysing && 'photo-sweep',
        )}
      >
        <img
          src={thumbUrl}
          alt={attributes ? `Your photo of: ${attributes.name}` : 'Your photo'}
          width={400}
          height={500}
          loading="lazy"
          decoding="async"
          className={cn('size-full object-cover', (isAnalysing || hasFailed) && 'opacity-60')}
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
      {!isAnalysing && !hasFailed && attributes && <ReadyText attributes={attributes} />}
    </li>
  );
}
