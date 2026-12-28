import type { ItemFilters } from '../api';
import { ColorChips } from './ColorChips';
import { ALL_SLOTS, SlotTabList } from './SlotTabList';

type Props = { filters: ItemFilters; onChange: (changes: ItemFilters) => void };

/** Has to be inside `Tabs`, because the grid below is the panel of the slot tabs. */
export function FilterBar({ filters, onChange }: Props) {
  return (
    <div className="grid gap-1.5">
      <SlotTabList selected={filters.slot ?? ALL_SLOTS} />
      <ColorChips selected={filters.color} onSelect={(color) => onChange({ color })} />
    </div>
  );
}
