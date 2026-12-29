import type { Item } from '@wearwise/shared';

/** The pieces of an outfit as a row of small photos. */
export function ItemStrip({ items }: { items: Item[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map(({ id, thumbUrl, attributes }) => (
        <img
          key={id}
          src={thumbUrl}
          alt={attributes?.name ?? 'An item from your wardrobe'}
          loading="lazy"
          decoding="async"
          className="aspect-4/5 w-14 rounded-xl bg-background object-cover sm:w-16"
        />
      ))}
    </span>
  );
}
