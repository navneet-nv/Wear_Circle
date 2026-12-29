import { Camera, Images, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { countUploads, MAX_PHOTOS_AT_ONCE, type Upload, type UploadQueue } from '../upload-queue';
import { PhotoPicker } from './PhotoPicker';
import { UploadRow } from './UploadRow';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  uploads: Upload[];
  queue: Pick<UploadQueue, 'add' | 'retry' | 'remove'>;
};

/** Choosing photos and watching them go up. Closing it does not stop anything. */
export function UploadSheet({ isOpen, onClose, uploads, queue }: Props) {
  const isWide = useMediaQuery('(min-width: 48rem)');
  // On a laptop the camera button would only open the same file window
  const hasCamera = useMediaQuery('(pointer: coarse)');
  const [leftOut, setLeftOut] = useState(0);
  const openerRef = useRef<Element>(null);
  const { total, added, failed, active } = countUploads(uploads);
  const hasUploads = total > 0;

  const pick = (files: File[]) => {
    setLeftOut(Math.max(0, files.length - MAX_PHOTOS_AT_ONCE));
    queue.add(files.slice(0, MAX_PHOTOS_AT_ONCE));
  };

  const handleOpenChange = (open: boolean) => {
    if (open) return;
    setLeftOut(0);
    onClose();
  };

  // Different buttons open the panel, so it has to remember where the keyboard was
  const returnFocus = (event: Event) => {
    event.preventDefault();
    const opener = openerRef.current;
    const isGone = !(opener instanceof HTMLElement) || opener === document.body;
    const target = isGone || !opener.isConnected ? document.querySelector('main') : opener;
    target?.focus({ preventScroll: true });
  };

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isWide ? 'right' : 'bottom'}
        showCloseButton={false}
        onOpenAutoFocus={() => (openerRef.current = document.activeElement)}
        onCloseAutoFocus={returnFocus}
        className="gap-0 text-base data-[side=bottom]:max-h-[88dvh] data-[side=bottom]:rounded-t-3xl data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="gap-1.5 p-5 pr-16">
          <SheetTitle className="display text-4xl font-extrabold">Add clothes</SheetTitle>
          <SheetDescription className={hasUploads ? 'sr-only' : 'text-base'}>
            One item per photo, on a plain background, in good light.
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
        <div className="space-y-3 px-5 pb-5">
          <div className={cn('flex gap-3', !hasUploads && 'flex-wrap')}>
            {hasCamera && (
              <PhotoPicker
                from="camera"
                label="Take photo"
                icon={Camera}
                variant="default"
                isCompact={hasUploads}
                onPick={pick}
              />
            )}
            <PhotoPicker
              from="gallery"
              label={hasCamera ? 'Choose from gallery' : 'Choose photos'}
              icon={Images}
              variant={hasCamera ? 'secondary' : 'default'}
              isCompact={hasUploads}
              onPick={pick}
            />
          </div>
          {leftOut > 0 && (
            <p role="alert" className="leading-snug font-medium">
              You can add {MAX_PHOTOS_AT_ONCE} photos at a time. {leftOut} more{' '}
              {leftOut === 1 ? 'was' : 'were'} left out, so pick {leftOut === 1 ? 'it' : 'them'}{' '}
              next.
            </p>
          )}
        </div>
        {hasUploads && (
          <>
            <p role="status" className="border-t px-5 pt-4 font-semibold">
              Added {added} of {total}
              {failed > 0 && <span className="text-destructive">, {failed} not added</span>}
            </p>
            <div
              role="region"
              aria-label="Your photos"
              tabIndex={0}
              className="min-h-0 flex-1 overflow-y-auto px-5 py-2"
            >
              <ul>
                {uploads.map((upload) => (
                  <UploadRow
                    key={upload.id}
                    upload={upload}
                    onRetry={queue.retry}
                    onRemove={queue.remove}
                  />
                ))}
              </ul>
            </div>
            <div className="border-t p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {active > 0 && (
                <p className="mb-3 text-muted-foreground">
                  Keep WearCircle open until everything is added.
                </p>
              )}
              <SheetClose asChild>
                <Button size="lg" variant="secondary" className="w-full rounded-full text-base">
                  {active > 0 ? 'Continue in the background' : 'Done'}
                </Button>
              </SheetClose>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
