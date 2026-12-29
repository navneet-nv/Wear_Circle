import { SLOTS } from '@wearcircle/shared';
import { useEffect, useRef } from 'react';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SLOT_LABELS } from '../labels';

export const ALL_SLOTS = 'all';

const TABS = [
  { value: ALL_SLOTS, label: 'All' },
  ...SLOTS.map((slot) => ({ value: slot, label: SLOT_LABELS[slot].many })),
];

/** The kinds of clothing. On a phone this is one row that swipes sideways. */
export function SlotTabList({ selected }: { selected: string }) {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>('[data-state=active]');
    if (row && tab) row.scrollLeft = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [selected]);

  return (
    <div ref={rowRef} className="filter-row relative">
      <TabsList
        aria-label="Kind of clothing"
        className="justify-start gap-2 bg-transparent p-0 group-data-horizontal/tabs:h-auto lg:flex-wrap"
      >
        {TABS.map(({ value, label }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="h-11 flex-none rounded-full border-border px-4 pt-1 text-base text-foreground hover:bg-muted data-active:border-primary data-active:bg-primary data-active:text-primary-foreground group-data-[variant=default]/tabs-list:data-active:shadow-none dark:text-foreground dark:data-active:border-primary dark:data-active:bg-primary dark:data-active:text-primary-foreground"
          >
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}
