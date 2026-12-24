import { useRef } from 'react';
import { Garment } from '@/garments/Garment';
import { useInView } from '@/hooks/use-in-view';
import { RAIL_ITEMS } from './rail-items';
import { useRailSwing } from './use-rail-swing';

export function WardrobeRail({ moving }: { moving: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const inView = useInView(railRef);
  useRailSwing(railRef, moving && inView);

  return (
    <section className="rail-section" aria-labelledby="rail-heading">
      <div className="rail-words">
        <h2 id="rail-heading" className="display">
          Everything you own, on one rail
        </h2>
        <p>
          Most of us wear the same five things and forget the rest. See your whole wardrobe at once,
          what you wear on repeat, and what still has its tag on.
        </p>
      </div>
      {/* Focusable, so the arrow keys can scroll it */}
      <div ref={railRef} className="rail" role="region" aria-label="Example wardrobe" tabIndex={0}>
        <ul>
          {RAIL_ITEMS.map((item) => (
            <li key={item.name}>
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
                <span>{item.worn}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
