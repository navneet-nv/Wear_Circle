import { Pause, Play } from 'lucide-react';
import { Link } from 'react-router';

type Props = { paused: boolean; onTogglePause: () => void };

export function LandingHeader({ paused, onTogglePause }: Props) {
  return (
    <header className="landing-header">
      <Link to="/" className="display" data-dye>
        WearWise
      </Link>
      <nav aria-label="Account">
        <button type="button" onClick={onTogglePause} aria-pressed={paused} data-dye>
          {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          <span className="sr-only">Pause the moving background</span>
        </button>
        <Link to="/sign-in" data-dye>
          Sign in
        </Link>
      </nav>
    </header>
  );
}
