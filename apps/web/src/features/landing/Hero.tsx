import { Fragment, type RefObject } from 'react';
import { Link } from 'react-router';
import { ChoicePills } from './ChoicePills';
import { FlatLay } from './FlatLay';
import { OCCASIONS, type Occasion } from './occasions';

const HEADLINE = ['Never wonder', 'what to wear', 'again'];
const CHOICES = OCCASIONS.map(({ cloth, label }) => ({ value: cloth, label }));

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
          Photograph your clothes and say where you are going. WearCircle makes the outfit from what
          you own.
        </p>
        <ChoicePills
          legend="Where are you going?"
          name="occasion"
          options={CHOICES}
          selected={occasion.cloth}
          onPick={(cloth, clientX, clientY) => {
            const next = OCCASIONS.find((option) => option.cloth === cloth);
            if (next) onPick(next, clientX, clientY);
          }}
        />
      </div>
      <FlatLay occasion={occasion} onLand={onLand} />
      <div className="hero-answer" data-calm data-dye aria-live={announce ? 'polite' : 'off'}>
        <p key={occasion.cloth}>
          <strong>{occasion.outfit}</strong> {occasion.reason}
        </p>
      </div>
      <div className="hero-start" data-calm>
        <Link to="/sign-up" className="cloth-button" data-dye>
          Start your wardrobe
        </Link>
        <small data-dye>Example outfits. Yours come from your own clothes.</small>
      </div>
    </section>
  );
}
