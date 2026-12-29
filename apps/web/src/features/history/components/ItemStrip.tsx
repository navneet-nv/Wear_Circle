import type { Item } from '@wearcircle/shared';
import { ClothesPhoto } from '@/features/wardrobe/components/ClothesPhoto';

/** The pieces of an outfit as a row of small photos. */
export function ItemStrip({ items }: { items: Item[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <ClothesPhoto
          key={item.id}
          item={item}
          alt={item.attributes?.name ?? 'An item from your wardrobe'}
          sizes="4rem"
          className="aspect-4/5 h-auto w-14 rounded-xl sm:w-16"
        />
      ))}
    </span>
  );
}
