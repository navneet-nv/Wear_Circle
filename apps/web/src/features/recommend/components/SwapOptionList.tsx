import type { Item } from '@wearcircle/shared';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ClothesPhoto } from '@/features/wardrobe/components/ClothesPhoto';
import { SLOT_LABELS } from '@/features/wardrobe/labels';
import { useSwapOptions } from '../hooks/use-outfit-actions';

type Props = {
  address: { id: string; index: number };
  piece: Item;
  isSwapping: boolean;
  onChoose: (itemId: string) => void;
};

/** What can take the place of a piece, best first. */
export function SwapOptionList({ address, piece, isSwapping, onChoose }: Props) {
  const { data, error, isPending, isFetching, refetch } = useSwapOptions(address, piece.id);

  if (isPending) {
    return (
      <div role="status" aria-label="Looking for other pieces" className="grid grid-cols-3 gap-3">
        <Skeleton className="aspect-4/5 rounded-2xl" />
        <Skeleton className="aspect-4/5 rounded-2xl" />
        <Skeleton className="aspect-4/5 rounded-2xl" />
      </div>
    );
  }
  if (!data) {
    return (
      <div role="alert" className="space-y-4">
        <p>{error.message}</p>
        <Button size="lg" disabled={isFetching} onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (data.data.length === 0) {
    const kind = piece.attributes
      ? SLOT_LABELS[piece.attributes.slot].many.toLowerCase()
      : 'pieces';
    return <p className="py-4 text-lg">You have no other {kind} that go with the rest.</p>;
  }
  return (
    <>
      <p className="mb-3 font-semibold">Goes well with the rest</p>
      <ul className="grid grid-cols-3 gap-3">
        {data.data.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={isSwapping}
              onClick={() => onChoose(item.id)}
              className="group w-full rounded-2xl text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring disabled:opacity-60"
            >
              <ClothesPhoto
                item={item}
                alt=""
                sizes="(min-width: 48rem) 8rem, 30vw"
                className="aspect-4/5 h-auto w-full rounded-2xl transition-transform duration-300 motion-safe:group-hover:scale-103"
              />
              <span className="mt-1.5 line-clamp-2 text-sm leading-snug font-medium break-words">
                {item.attributes?.name ?? 'Item'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
