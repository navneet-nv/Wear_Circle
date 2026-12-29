import type { Item } from '@wearcircle/shared';
import { useId } from 'react';
import { ClothesPhoto } from '@/features/wardrobe/components/ClothesPhoto';

type Props = { pieces: Item[]; selectedId: string; onSelect: (id: string) => void };

/** Which piece of the outfit to change: radio buttons that look like its photos. */
export function PiecePicker({ pieces, selectedId, onSelect }: Props) {
  const name = useId();
  return (
    <fieldset className="px-5 pb-4">
      <legend className="sr-only">Piece to change</legend>
      <div className="flex flex-wrap gap-2.5">
        {pieces.map((item) => (
          <label
            key={item.id}
            className="relative block w-16 cursor-pointer overflow-hidden rounded-xl bg-secondary opacity-70 ring-offset-2 ring-offset-popover transition-opacity hover:opacity-100 has-checked:opacity-100 has-checked:ring-3 has-checked:ring-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-6 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name={name}
              checked={item.id === selectedId}
              onChange={() => onSelect(item.id)}
              className="sr-only"
            />
            <ClothesPhoto
              item={item}
              alt={item.attributes?.name ?? 'A piece of this outfit'}
              sizes="4rem"
              className="aspect-4/5 h-auto w-full"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
