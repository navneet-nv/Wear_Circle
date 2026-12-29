import type { Item } from '@wearcircle/shared';
import { cn } from '@/lib/utils';

export function ItemPhoto({ item }: { item: Item }) {
  const { attributes, imageUrl, status } = item;
  return (
    <div
      className={cn(
        'relative aspect-4/5 max-h-[60dvh] w-full overflow-hidden rounded-3xl bg-secondary md:max-h-[calc(100dvh-10rem)]',
        status === 'processing' && 'photo-sweep',
      )}
    >
      <img
        src={imageUrl}
        alt={attributes ? `Your photo of: ${attributes.name}` : 'Your photo'}
        className="size-full object-contain"
      />
    </div>
  );
}
