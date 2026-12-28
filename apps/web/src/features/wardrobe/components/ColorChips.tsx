import { Button } from '@/components/ui/button';
import { COLORS } from '../colors';

type Props = { selected: string | undefined; onSelect: (color: string | undefined) => void };

/** One colour at a time. Tapping the chosen one again turns the filter off. */
export function ColorChips({ selected, onSelect }: Props) {
  return (
    <div role="group" aria-label="Colour" className="filter-row flex gap-2">
      {COLORS.map(({ name, hex }) => (
        <Button
          key={name}
          variant="outline"
          aria-pressed={name === selected}
          onClick={() => onSelect(name === selected ? undefined : name)}
          className="h-11 rounded-full pr-4 pl-2.5 text-base capitalize aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground dark:border-border dark:bg-transparent dark:aria-pressed:border-primary dark:aria-pressed:bg-accent"
        >
          <span
            aria-hidden
            className="size-6 rounded-full border border-foreground/20"
            style={{ background: hex }}
          />
          <span className="pt-0.5">{name}</span>
        </Button>
      ))}
    </div>
  );
}
