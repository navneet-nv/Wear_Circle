import { Button } from '@/components/ui/button';

/** The names are what the AI calls these colours; the search matches whole words in them. */
const COLORS = [
  { name: 'black', hex: '#1b1a1d' },
  { name: 'white', hex: '#ffffff' },
  { name: 'grey', hex: '#8f9199' },
  { name: 'navy', hex: '#1f2a55' },
  { name: 'blue', hex: '#2f6fd0' },
  { name: 'green', hex: '#2c8a57' },
  { name: 'yellow', hex: '#f3c11b' },
  { name: 'orange', hex: '#ee7b22' },
  { name: 'red', hex: '#cf2230' },
  { name: 'maroon', hex: '#6e1428' },
  { name: 'pink', hex: '#ec5a9c' },
  { name: 'purple', hex: '#7a43b6' },
  { name: 'brown', hex: '#7a4a2b' },
  { name: 'beige', hex: '#dcc7a1' },
  { name: 'gold', hex: '#cfa03a' },
];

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
