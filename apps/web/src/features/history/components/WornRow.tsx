import type { WearLog } from '@wearcircle/shared';
import { Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { answerPath } from '@/features/recommend/navigation';
import { ConfirmDialog } from '@/features/wardrobe/components/ConfirmDialog';
import { toWords } from '@/features/wardrobe/labels';
import { dayInWords, today } from '@/lib/days';
import { useRemoveWearLog } from '../hooks/use-remove-wear-log';
import { ItemStrip } from './ItemStrip';

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What was worn on a day, or is planned for it. */
export function WornRow({ log }: { log: WearLog }) {
  const remove = useRemoveWearLog();
  const { wornOn, occasionType, items, isComplete, recommendationId } = log;
  const day = dayInWords(wornOn);
  return (
    <li className="space-y-3 rounded-3xl bg-secondary p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display text-3xl break-words">{capitalise(day)}</h2>
          <p className="text-muted-foreground">
            {wornOn > today() && 'Planned · '}
            {toWords(occasionType)}
          </p>
        </div>
        <ConfirmDialog
          trigger={
            <Button
              variant="ghost"
              aria-label={`Remove ${day} from your history`}
              className="-mt-1 -mr-1 size-11 shrink-0 rounded-full"
            >
              <Trash2 aria-hidden className="size-5" />
            </Button>
          }
          title="Remove this day?"
          text="These clothes will no longer count as worn then. Your clothes stay in your wardrobe."
          confirmLabel="Remove"
          confirmVariant="destructive"
          onConfirm={() => remove.mutate(log)}
          focusAfterConfirm={() => document.querySelector('[role=tabpanel][data-state=active]')}
        />
      </div>
      {items.length > 0 && <ItemStrip items={items} />}
      {!isComplete && (
        <p className="text-muted-foreground">Something you wore is no longer in your wardrobe.</p>
      )}
      <Link
        to={answerPath(recommendationId)}
        viewTransition
        className="inline-flex min-h-11 items-center rounded font-medium text-primary underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-ring"
      >
        See the outfit ideas
      </Link>
    </li>
  );
}
