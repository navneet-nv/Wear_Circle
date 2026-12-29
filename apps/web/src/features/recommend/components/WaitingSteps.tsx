import { Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// How long the steps before it usually take. The last one goes on until the answer is there.
const STEP_STARTS_MS = [0, 1500, 2600];
const SLOW_AFTER_MS = 12_000;

/** Shows what is happening. The times are typical ones, so there is no percentage to believe in. */
export function WaitingSteps({ itemCount }: { itemCount: number | undefined }) {
  const [current, setCurrent] = useState(0);
  const [isSlow, setIsSlow] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form with the focused button has just gone
  useLayoutEffect(() => headingRef.current?.focus(), []);

  useEffect(() => {
    const timers = STEP_STARTS_MS.map((start, step) => setTimeout(() => setCurrent(step), start));
    timers.push(setTimeout(() => setIsSlow(true), SLOW_AFTER_MS));
    return () => timers.forEach(clearTimeout);
  }, []);

  const steps = [
    'Understanding your occasion',
    itemCount === undefined ? 'Picking from your wardrobe' : `Picking from your ${itemCount} items`,
    'Styling your outfits',
  ];
  return (
    <div className="grid min-h-[60dvh] max-w-2xl content-center gap-8">
      <h1 ref={headingRef} tabIndex={-1} className="display text-6xl outline-none sm:text-7xl">
        Finding your outfits
      </h1>
      <ol className="space-y-4">
        {steps.map((step, index) => {
          const isDone = index < current;
          const isCurrent = index === current;
          return (
            <li
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex items-center gap-4 text-xl transition-colors duration-300',
                isCurrent ? 'font-semibold' : 'text-muted-foreground',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors duration-300',
                  isDone && 'border-primary bg-primary text-primary-foreground',
                  isCurrent && 'border-primary',
                )}
              >
                {isDone && <Check className="size-5" />}
                {isCurrent && (
                  <span className="size-3.5 rounded-full bg-primary motion-safe:animate-pulse" />
                )}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          );
        })}
      </ol>
      <p role="status" className="min-h-14 text-muted-foreground">
        <span className="sr-only">{steps[current]}. </span>
        {isSlow && 'This takes longer than usual. Please keep this page open.'}
      </p>
    </div>
  );
}
