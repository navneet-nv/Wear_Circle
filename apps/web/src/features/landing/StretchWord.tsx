import { useEffect, useRef } from 'react';
import { useInView } from '@/hooks/use-in-view';

const NARROW = 75;
const WIDE = 125;
/** Part of the screen's width that one pull covers. More, and the word outgrows a phone. */
const REACH = 0.2;

type Props = { children: string; moving: boolean };

/** Letters that widen near the pointer, like knitwear being pulled. On its own, a slow wave. */
export function StretchWord({ children, moving }: Props) {
  const ref = useRef<HTMLParagraphElement>(null);
  const inView = useInView(ref);

  useEffect(() => {
    const word = ref.current;
    if (!word || !moving || !inView) return;
    const letters = [...word.querySelectorAll('span')];
    let pointerX: number | null = null;
    let frame = 0;

    const onMove = (event: PointerEvent) => {
      const box = word.getBoundingClientRect();
      const near = event.clientY > box.top - 160 && event.clientY < box.bottom + 160;
      pointerX = near ? event.clientX : null;
    };
    const step = (now: number) => {
      const wave = (Math.sin(now / 1500) * 0.5 + 0.5) * window.innerWidth;
      const target = pointerX ?? wave;
      const reach = window.innerWidth * REACH;
      // Read every position before writing, so the browser lays the line out once per frame
      const centres = letters.map((letter) => letter.offsetLeft + letter.offsetWidth / 2);
      const left = word.getBoundingClientRect().left - word.offsetLeft;
      letters.forEach((letter, index) => {
        const distance = ((centres[index] ?? 0) + left - target) / reach;
        const wanted = NARROW + (WIDE - NARROW) * Math.exp(-distance * distance);
        const current = Number.parseFloat(letter.style.fontStretch) || NARROW;
        letter.style.fontStretch = `${(current + (wanted - current) * 0.12).toFixed(2)}%`;
      });
      frame = requestAnimationFrame(step);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    frame = requestAnimationFrame(step);
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(frame);
    };
  }, [moving, inView]);

  return (
    <p ref={ref} className="stretch-word display" role="img" aria-label={children}>
      {[...children].map((letter, index) => (
        <span key={`${letter}-${index}`} data-dye aria-hidden>
          {letter}
        </span>
      ))}
    </p>
  );
}
