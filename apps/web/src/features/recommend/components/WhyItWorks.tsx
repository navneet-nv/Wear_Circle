import { ChevronDown } from 'lucide-react';
import type { ScoreRow } from '../score-view';

export function WhyItWorks({ rows }: { rows: ScoreRow[] }) {
  return (
    <details className="group">
      <summary className="-ml-1 flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-full pr-3 pl-1 font-medium text-primary focus-visible:outline-3 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown
          aria-hidden
          className="size-5 transition-transform duration-200 group-open:rotate-180"
        />
        <span className="pt-0.5">Why this works</span>
      </summary>
      <dl className="space-y-3 pt-2 pb-1">
        {rows.map(({ label, share, word }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
            <dt>{label}</dt>
            <dd className="font-medium text-muted-foreground">{word}</dd>
            <span aria-hidden className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${Math.round(share * 100)}%` }}
              />
            </span>
          </div>
        ))}
      </dl>
    </details>
  );
}
