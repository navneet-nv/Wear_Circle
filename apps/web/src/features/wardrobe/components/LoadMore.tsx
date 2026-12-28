import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

type Props = {
  isLoading: boolean;
  /** Something else is loading, or the last try failed: wait for a tap instead of starting now. */
  isPaused: boolean;
  error: string | undefined;
  onLoad: () => void;
};

/** Loads the next page shortly before the end is reached. The button works without scrolling. */
export function LoadMore({ isLoading, isPaused, error, onLoad }: Props) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!endRef.current || isLoading || isPaused) return;
    // A new observer after every page reports at once where the end is now
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) onLoad();
      },
      { rootMargin: '800px 0px' },
    );
    observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [isLoading, isPaused, onLoad]);

  return (
    <div ref={endRef} className="mt-8 grid justify-items-center gap-3 text-center">
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button size="lg" variant="secondary" disabled={isLoading} onClick={onLoad}>
        {isLoading ? 'Loading more…' : error ? 'Try again' : 'Load more'}
      </Button>
    </div>
  );
}
