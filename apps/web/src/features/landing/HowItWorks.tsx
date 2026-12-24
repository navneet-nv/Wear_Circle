import { DescribeStep } from './DescribeStep';
import { SnapStep } from './SnapStep';
import { WearStep } from './WearStep';

export function HowItWorks({ moving }: { moving: boolean }) {
  return (
    <section aria-labelledby="how-it-works">
      <h2 id="how-it-works" className="sr-only">
        How it works
      </h2>
      <ol className="steps">
        <SnapStep />
        <DescribeStep moving={moving} />
        <WearStep />
      </ol>
    </section>
  );
}
