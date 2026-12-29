import type { RefObject } from 'react';
import { Link } from 'react-router';
import { LegalLinks } from '@/features/legal/components/LegalLinks';
import { FlatLay } from './FlatLay';
import type { Occasion } from './occasions';
import { StretchWord } from './StretchWord';

type Props = { ref: RefObject<HTMLElement | null>; occasion: Occasion; moving: boolean };

export function ClosingCall({ ref, occasion, moving }: Props) {
  return (
    <footer ref={ref} className="closing">
      <div className="closing-words" data-calm>
        <h2 className="display" data-dye>
          <span>You already own</span> <span>the outfit</span>
        </h2>
        <div className="closing-actions">
          <Link to="/sign-up" className="cloth-button" data-dye>
            Start your wardrobe
          </Link>
          <Link to="/sign-in" data-dye>
            Sign in
          </Link>
        </div>
        <LegalLinks className="closing-legal" />
      </div>
      <FlatLay occasion={occasion} />
      <StretchWord moving={moving}>WearCircle</StretchWord>
    </footer>
  );
}
