import { useLayoutEffect, useRef, useState } from 'react';
import { Garment } from '@/garments/Garment';
import { useInView } from '@/hooks/use-in-view';
import { ChoicePills } from './ChoicePills';
import { RAIL_ITEMS, RAIL_VIEWS, wornText, type RailView } from './rail-items';
import { useRailSwing } from './use-rail-swing';
import { useSlide } from './use-slide';

const SLIDE_SWING = 60;

export function WardrobeRail({ moving }: { moving: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [view, setView] = useState<RailView>('all');
  const inView = useInView(railRef);
  const swing = useRailSwing(railRef, moving && inView);
  // The chosen clothes are at the front of the rail. This runs before the slide measures anything.
  useLayoutEffect(() => {
    if (railRef.current) railRef.current.scrollLeft = 0;
  }, [view]);
  const rememberPlaces = useSlide(listRef, moving);

  const { label, matches } = RAIL_VIEWS.find(({ value }) => value === view) ?? RAIL_VIEWS[0];
  const chosen = RAIL_ITEMS.filter(matches);
  const others = RAIL_ITEMS.filter((item) => !matches(item));

  return (
    <section className="rail-section" aria-labelledby="rail-heading">
      <div className="rail-words">
        <h2 id="rail-heading" className="display">
          <span>
            Everything <span>you own,</span>
          </span>{' '}
          <span>on one rail</span>
        </h2>
        <p>
          Most of us wear the same five things and forget the rest. See your whole wardrobe at once,
          what you wear on repeat, and what still has its tag on.
        </p>
        <div className="rail-choice">
          <ChoicePills
            legend="Look through an example wardrobe"
            name="rail-view"
            options={RAIL_VIEWS}
            selected={view}
            onPick={(next) => {
              rememberPlaces();
              setView(next);
              swing(SLIDE_SWING);
            }}
          />
          <p aria-live="polite">
            {view === 'all'
              ? `${RAIL_ITEMS.length} clothes`
              : `${label}: ${chosen.length} of ${RAIL_ITEMS.length}`}
          </p>
        </div>
      </div>
      {/* Focusable, so the arrow keys can scroll it */}
      <div ref={railRef} className="rail" role="region" aria-label="Example wardrobe" tabIndex={0}>
        <ul ref={listRef}>
          {[...chosen, ...others].map((item) => (
            <li key={item.name} data-chosen={matches(item)}>
              <div className="hanger" data-hanger>
                <svg viewBox="0 0 120 64" aria-hidden>
                  <path d="M60 30V22C60 17 68 17 68 10C68 3 57 1 54 8M60 30L112 54Q116 60 108 60H12Q4 60 8 54Z" />
                </svg>
                <Garment
                  name={item.garment}
                  color={item.color}
                  {...(item.trim && { trim: item.trim })}
                />
              </div>
              <p>
                <strong>{item.name}</strong>
                <span>{wornText(item.worn)}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
