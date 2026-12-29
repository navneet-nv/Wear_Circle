import type { Item } from '@wearcircle/shared';
import { Link } from 'react-router';
import { ClothesPhoto } from '@/features/wardrobe/components/ClothesPhoto';
import { itemPath } from '@/features/wardrobe/navigation';
import { cn } from '@/lib/utils';

// The width of a card and of half a card: three next to each other on a laptop, one on a phone
const WHOLE = '(min-width: 64rem) 25vw, (min-width: 40rem) 28rem, 100vw';
const HALF = '(min-width: 64rem) 13vw, (min-width: 40rem) 14rem, 50vw';

type PhotoProps = { item: Item; sizes: string; className?: string };

function Photo({ item, sizes, className }: PhotoProps) {
  return (
    <Link
      to={itemPath(item.id)}
      viewTransition
      className={cn(
        // The focus ring lies on top of the photo. An outline would be hidden behind it.
        'relative block overflow-hidden bg-secondary outline-none after:absolute after:inset-0 after:rounded-[inherit] focus-visible:after:shadow-[inset_0_0_0_4px_var(--ring),inset_0_0_0_7px_var(--background)]',
        className,
      )}
    >
      <ClothesPhoto
        item={item}
        alt={item.attributes?.name ?? 'An item from your wardrobe'}
        sizes={sizes}
        className="absolute inset-0 size-full"
      />
    </Link>
  );
}

/**
 * The clothes of an outfit in one frame of the same size, whatever their number: a one-piece fills
 * it and the shoes sit in its corner; a top and a bottom stand side by side above the shoes.
 */
export function OutfitPhotos({ items }: { items: Item[] }) {
  const isAccessory = (item: Item) => item.attributes?.slot === 'accessory';
  const clothes = items.filter((item) => !isAccessory(item));
  const accessories = items.filter(isAccessory);
  const [first, second] = clothes;

  return (
    <div className="space-y-1.5">
      <div className="relative aspect-4/5 overflow-hidden rounded-3xl bg-secondary">
        {clothes.length <= 2 ? (
          <>
            {first && (
              <Photo item={first} sizes={WHOLE} className="absolute inset-0 h-full rounded-3xl" />
            )}
            {second && (
              <Photo
                item={second}
                sizes={HALF}
                className="absolute! right-3 bottom-3 aspect-4/5 w-2/5 rounded-2xl ring-4 ring-background"
              />
            )}
          </>
        ) : (
          <div
            className={cn(
              'grid h-full grid-cols-2 gap-1.5 bg-background',
              clothes.length === 3 ? 'grid-rows-[5fr_4fr]' : 'grid-rows-2',
            )}
          >
            {clothes.map((item, index) => (
              <Photo
                key={item.id}
                item={item}
                sizes={clothes.length === 3 && index === 2 ? WHOLE : HALF}
                className={cn(clothes.length === 3 && index === 2 && 'col-span-2')}
              />
            ))}
          </div>
        )}
      </div>
      {accessories.length > 0 && (
        <ul className="flex gap-1.5">
          {accessories.map((item) => (
            <li key={item.id}>
              <Photo item={item} sizes="4rem" className="size-16 rounded-2xl" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
