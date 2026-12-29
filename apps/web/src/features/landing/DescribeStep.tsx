import type { CSSProperties } from 'react';

const SENTENCE = "Cousin's wedding, evening, outdoor";
const UNDERSTOOD = ['Wedding', 'Evening', 'Outdoor', 'Dressy: 4 or 5 of 5'];

export function DescribeStep({ begun }: { begun: boolean }) {
  return (
    <li className="step step-describe">
      <div className="step-words">
        <h3 className="display">Describe</h3>
        <p>Say where you are going, in English or Hinglish, the way you would tell a friend.</p>
      </div>
      <div className="step-picture" data-scene data-begun={begun}>
        <p className="typed">
          <span className="sr-only">For example: {SENTENCE}</span>
          <span aria-hidden>
            {[...SENTENCE].map((letter, index) => (
              <span key={index} style={{ '--order': index } as CSSProperties}>
                {letter}
              </span>
            ))}
          </span>
        </p>
        <div className="understood">
          <p>What WearCircle understands</p>
          <ul>
            {UNDERSTOOD.map((tag, index) => (
              <li key={tag} className="pop" style={{ '--order': index } as CSSProperties}>
                {tag}
              </li>
            ))}
          </ul>
        </div>
        <p className="also-works">
          Also works: <span lang="hi-Latn">“Nani ke ghar function hai”</span>
        </p>
      </div>
    </li>
  );
}
