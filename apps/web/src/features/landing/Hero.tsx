import { Fragment, type RefObject } from 'react';
import { Link } from 'react-router';
import { FlatLay } from './FlatLay';
import { OccasionPicker } from './OccasionPicker';
import { OCCASIONS, type Occasion } from './occasions';

const HEADLINE = ['Never wonder', 'what to wear', 'again'];

type Props = {
  ref: RefObject<HTMLElement | null>;
  occasion: Occasion;
  onPick: (occasion: Occasion, clientX: number, clientY: number) => void;
  onLand: (clientX: number, clientY: number) => void;
  /** Off while the page changes occasions by itself, so readers are not interrupted. */
  announce: boolean;
};

export function Hero({ ref, occasion, onPick, onLand, announce }: Props) {
  return (
    <section ref={ref} className="hero">
      <div className="hero-words" data-calm>
        <h1 className="display">
          {HEADLINE.map((line) => (
            <Fragment key={line}>
              <span className="hero-line">
                {line.split(' ').map((word) => (
                  <Fragment key={word}>
                    <span data-dye>{word}</span>{' '}
                  </Fragment>
                ))}
              </span>{' '}
            </Fragment>
          ))}
        </h1>
        <p className="hero-intro" data-dye>
          Photograph the clothes you own and say where you are going. WearWise puts the outfit
          together, only from your own wardrobe.
        </p>
      </div>
      <div className="hero-try" data-calm data-dye>
        <OccasionPicker occasions={OCCASIONS} selected={occasion} onPick={onPick} />
        <p key={occasion.cloth} className="hero-answer" aria-live={announce ? 'polite' : 'off'}>
          <strong>{occasion.outfit}</strong> {occasion.reason}
        </p>
        <div className="hero-actions">
          <Link to="/sign-up" className="cloth-button" data-dye>
            Start your wardrobe
          </Link>
          <small data-dye>Example outfits. Yours come from your own clothes.</small>
        </div>
      </div>
      <FlatLay occasion={occasion} onLand={onLand} />
    </section>
  );
}
