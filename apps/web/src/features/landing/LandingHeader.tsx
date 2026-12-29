import { Pause, Play } from 'lucide-react';
import { Link } from 'react-router';

type Props = {
  paused: boolean;
  onTogglePause: () => void;
  /** True once the first screen is gone: the header follows along and offers the next step. */
  following: boolean;
};

export function LandingHeader({ paused, onTogglePause, following }: Props) {
  return (
    <header className="landing-header" data-following={following}>
      <Link to="/" className="display" data-dye>
        WearCircle
      </Link>
      <nav aria-label="Account">
        <button type="button" onClick={onTogglePause} aria-pressed={paused} data-dye>
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          <span className="sr-only">Pause the moving background</span>
        </button>
        <Link to="/sign-in" className="header-sign-in" data-dye>
          Sign in
        </Link>
        {following && (
          <Link to="/sign-up" className="header-start">
            Start your wardrobe
          </Link>
        )}
      </nav>
    </header>
  );
}
