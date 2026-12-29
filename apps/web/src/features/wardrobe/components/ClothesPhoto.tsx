import type { Item } from '@wearcircle/shared';
import { cn } from '@/lib/utils';

type Props = {
  item: Pick<Item, 'thumbUrl' | 'thumbSrcSet' | 'attributes'>;
  alt: string;
  /** How wide it is on screen. The browser picks the lightest copy that is sharp enough. */
  sizes: string;
  className?: string;
};

/** A photo of clothes, cropped to 4:5. Until it is loaded, its place has the colour of the item. */
export function ClothesPhoto({ item, alt, sizes, className }: Props) {
  const color = item.attributes?.colors[0]?.hex;
  return (
    <img
      src={item.thumbUrl}
      srcSet={item.thumbSrcSet}
      sizes={sizes}
      alt={alt}
      width={400}
      height={500}
      loading="lazy"
      decoding="async"
      className={cn('bg-secondary object-cover', className)}
      style={
        color ? { backgroundColor: `color-mix(in oklab, ${color} 30%, var(--secondary))` } : {}
      }
    />
  );
}
