import { useRef, type CSSProperties } from 'react';
import { Garment } from '@/garments/Garment';
import { useScenes } from './use-scenes';

const LENGTHS_MS = [0] as const;
const REMOVED = ['Place: your home', 'Date: Sunday, 9:42 pm', 'Phone: make and model'];

/** A photo whose label (what phones hide inside every picture) gets crossed out. */
export function PrivacyPhoto({ moving }: { moving: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [begun = false] = useScenes(ref, LENGTHS_MS, moving);

  return (
    <div ref={ref} className="privacy-photo" aria-hidden>
      <div className="print" data-scene data-begun={begun}>
        <div className="print-picture">
          <Garment name="shirt" color="#f4c9d6" trim="#ffffff" />
        </div>
        <ul className="print-label">
          {REMOVED.map((line, index) => (
            <li key={line}>
              <span style={{ '--order': index } as CSSProperties}>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
