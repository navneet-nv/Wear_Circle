import type { Outfit } from '@wearcircle/shared';
import { ArrowLeftRight, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useSwapPiece } from '../hooks/use-outfit-actions';
import { PiecePicker } from './PiecePicker';
import { SwapOptionList } from './SwapOptionList';

type Props = { id: string; index: number; outfit: Outfit };

/** Exchanges one piece of an outfit: first which one, then for what. */
export function SwapSheet({ id, index, outfit }: Props) {
  const isWide = useMediaQuery('(min-width: 48rem)');
  const [isOpen, setIsOpen] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const swap = useSwapPiece({ id, index });
  // After a swap the piece that was chosen is no longer part of the outfit
  const piece = outfit.items.find((item) => item.id === chosenId) ?? outfit.items[0];

  const exchange = (itemId: string) => {
    if (!piece) return;
    swap.mutate(
      { replace: piece.id, with: itemId },
      {
        onSuccess: () => {
          setIsOpen(false);
          toast.success('Swapped');
        },
      },
    );
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" className="-ml-2 h-11 rounded-full px-2 pr-4 text-base">
          <ArrowLeftRight aria-hidden className="size-5" /> Swap a piece
        </Button>
      </SheetTrigger>
      <SheetContent
        side={isWide ? 'right' : 'bottom'}
        showCloseButton={false}
        className="gap-0 text-base data-[side=bottom]:h-[82dvh] data-[side=bottom]:rounded-t-3xl data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="gap-1.5 p-5 pr-16">
          <SheetTitle className="display text-4xl font-extrabold">Swap a piece</SheetTitle>
          <SheetDescription className="text-base">
            Choose what to change. The rest stays as it is.
          </SheetDescription>
        </SheetHeader>
        <SheetClose asChild>
          <Button
            variant="ghost"
            aria-label="Close"
            className="absolute top-3 right-3 size-11 rounded-full"
          >
            <X aria-hidden className="size-5" />
          </Button>
        </SheetClose>
        {piece && (
          <>
            <PiecePicker pieces={outfit.items} selectedId={piece.id} onSelect={setChosenId} />
            <div className="min-h-0 flex-1 overflow-y-auto border-t p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              <SwapOptionList
                address={{ id, index }}
                piece={piece}
                isSwapping={swap.isPending}
                onChoose={exchange}
              />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
