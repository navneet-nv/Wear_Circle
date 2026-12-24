import type { RefObject } from 'react';
import { Link } from 'react-router';
import { StretchWord } from './StretchWord';

type Props = { ref: RefObject<HTMLElement | null>; moving: boolean };

export function ClosingCall({ ref, moving }: Props) {
  return (
    <footer ref={ref} className="closing">
      <div data-calm>
        <h2 className="display" data-dye>
          You already own the outfit
        </h2>
        <div className="closing-actions">
          <Link to="/sign-up" className="cloth-button" data-dye>
            Start your wardrobe
          </Link>
          <Link to="/sign-in" data-dye>
            Sign in
          </Link>
        </div>
      </div>
      <StretchWord moving={moving}>WearWise</StretchWord>
    </footer>
  );
}
