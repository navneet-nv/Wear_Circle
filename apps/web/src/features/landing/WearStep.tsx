import type { CSSProperties } from 'react';
import { Garment } from '@/garments/Garment';
import { GARMENT_SHAPES } from '@/garments/garment-shapes';
import { STORY_OUTFITS } from './story-outfits';

export function WearStep({ begun }: { begun: boolean }) {
  return (
    <li className="step step-wear">
      <div className="step-words">
        <h3 className="display">Wear</h3>
        <p>
          Get three complete outfits, each with a reason. Only things you own, and it remembers what
          you wore last week.
        </p>
      </div>
      <ul
        className="step-picture outfits"
        data-scene
        data-begun={begun}
        aria-label="Example outfits"
      >
        {STORY_OUTFITS.map(({ title, reason, pieces }, index) => (
          <li key={title} className="outfit" style={{ '--order': index } as CSSProperties}>
            <div className="outfit-pieces">
              {pieces.map(({ garment, color, trim }) => (
                <span
                  key={garment}
                  style={{ '--tall': GARMENT_SHAPES[garment].height } as CSSProperties}
                >
                  <Garment name={garment} color={color} {...(trim && { trim })} />
                </span>
              ))}
            </div>
            <p>
              <strong>{title}</strong> {reason}
            </p>
          </li>
        ))}
      </ul>
    </li>
  );
}
