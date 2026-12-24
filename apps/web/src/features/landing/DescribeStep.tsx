import { useEffect, useRef, useState } from 'react';
import { useInView } from '@/hooks/use-in-view';

const PHRASES = [
  "Cousin's wedding, evening, outdoor",
  'Nani ke ghar function hai',
  'First day of my internship',
  'Night train home from hostel',
];
const TYPE_MS = 55;
const READ_MS = 1900;

export function DescribeStep({ moving }: { moving: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  const inView = useInView(ref);
  const [phrase, setPhrase] = useState(0);
  const [typed, setTyped] = useState(PHRASES[0]?.length ?? 0);
  const text = PHRASES[phrase] ?? '';

  useEffect(() => {
    if (!moving || !inView) return;
    const finished = typed >= text.length;
    const timer = window.setTimeout(
      () => {
        if (!finished) {
          setTyped(typed + 1);
          return;
        }
        setPhrase((phrase + 1) % PHRASES.length);
        setTyped(0);
      },
      finished ? READ_MS : TYPE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [moving, inView, phrase, typed, text]);

  return (
    <li ref={ref} className="step step-describe">
      <div className="step-words">
        <h3 className="display">Describe</h3>
        <p>Say where you are going, in English or Hinglish, the way you would tell a friend.</p>
      </div>
      <div className="step-picture" aria-hidden>
        <p className="typed">
          {moving ? text.slice(0, typed) : text}
          <span className="typed-caret" />
        </p>
      </div>
    </li>
  );
}
