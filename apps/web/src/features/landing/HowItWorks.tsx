import { useRef } from 'react';
import { DescribeStep } from './DescribeStep';
import { SnapStep } from './SnapStep';
import { useScenes } from './use-scenes';
import { WearStep } from './WearStep';

/** How long each step needs before the next one may start. They match the delays in the CSS. */
const LENGTHS_MS = [1500, 2700, 0] as const;

/** One story in three steps: this anarkali, that wedding, and the outfit that comes of it. */
export function HowItWorks({ moving }: { moving: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  const [snapped = false, described = false, worn = false] = useScenes(ref, LENGTHS_MS, moving);

  return (
    <section aria-labelledby="how-it-works">
      <h2 id="how-it-works" className="sr-only">
        How it works
      </h2>
      <ol ref={ref} className="steps">
        <SnapStep begun={snapped} />
        <DescribeStep begun={described} />
        <WearStep begun={worn} />
      </ol>
    </section>
  );
}
