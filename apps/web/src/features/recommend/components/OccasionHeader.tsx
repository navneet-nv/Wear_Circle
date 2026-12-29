import type { Recommendation } from '@wearcircle/shared';
import { useLayoutEffect, useRef } from 'react';
import { ClothPanel } from '@/cloth/ClothPanel';
import { clothFor, occasionFacts, occasionTitle } from '../occasion-view';

type Props = Pick<Recommendation, 'input' | 'occasion'> & {
  /** Moves the focus here, so that a screen reader starts with the answer. */
  takesFocus: boolean;
};

/** What we understood, on the cloth that belongs to the occasion. */
export function OccasionHeader({ input, occasion, takesFocus }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Before the page is painted, so there is no moment without a focused element
  useLayoutEffect(() => {
    if (takesFocus) headingRef.current?.focus({ preventScroll: true });
  }, [takesFocus]);

  return (
    <ClothPanel
      cloth={clothFor(occasion)}
      className="flex min-h-56 flex-col justify-end rounded-3xl p-5 sm:min-h-64 sm:p-8"
    >
      <div data-calm className="max-w-2xl space-y-3">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="display text-6xl break-words outline-none sm:text-8xl"
        >
          {occasionTitle(occasion)}
        </h1>
        <p className="line-clamp-3 text-lg leading-snug font-medium break-words">“{input.text}”</p>
        <ul aria-label="What we understood" className="flex flex-wrap gap-2">
          {occasionFacts(occasion).map((fact) => (
            <li
              key={fact}
              className="rounded-full border border-current px-3 pt-1 pb-0.5 text-sm font-semibold"
            >
              {fact}
            </li>
          ))}
        </ul>
      </div>
    </ClothPanel>
  );
}
