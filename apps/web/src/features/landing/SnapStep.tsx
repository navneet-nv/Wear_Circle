import type { CSSProperties } from 'react';
import { Garment } from '@/garments/Garment';

const TAGS = ['Anarkali', 'Green', 'Silk', 'Dressy: 4 of 5', 'Weddings, Diwali'];

export function SnapStep({ begun }: { begun: boolean }) {
  return (
    <li className="step step-snap">
      <div className="step-words">
        <h3 className="display">Snap</h3>
        <p>
          Take a photo of anything you own. WearCircle works out what it is, its colours and how
          dressy it is. You can correct anything.
        </p>
      </div>
      <div className="step-picture" data-scene data-begun={begun} aria-hidden>
        <div className="viewfinder">
          <Garment name="anarkali" color="#12805a" trim="#f2c14e" />
          <span className="viewfinder-flash" />
        </div>
        <ul className="snap-tags">
          {TAGS.map((tag, index) => (
            <li key={tag} className="pop" style={{ '--order': index } as CSSProperties}>
              {tag}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
