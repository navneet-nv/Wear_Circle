import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { countUploads, type UploadQueue } from '../upload-queue';
import { UploadSheet } from './UploadSheet';

const photos = (count: number) => (count === 1 ? '1 photo' : `${count} photos`);

type Props = {
  queue: UploadQueue;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
};

/** The upload panel, and a small button that stands in for it while it is closed. */
export function UploadTray({ queue, isOpen, onOpen, onClose }: Props) {
  const uploads = useSyncExternalStore(queue.subscribe, queue.getUploads);
  const { total, added, failed, active } = countUploads(uploads);
  const isUploading = active > 0;

  useEffect(() => {
    if (!isUploading) return;
    // The browser asks "Leave site?", because closing the tab loses what is still going up
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isUploading]);

  useEffect(() => {
    if (isOpen || isUploading || added === 0) return;
    toast.success(`${photos(added)} added to your wardrobe`);
    queue.clearAdded();
  }, [isOpen, isUploading, added, queue]);

  const close = () => {
    // The panel has just shown these, so there is no need for a message about them
    if (!isUploading) queue.clearAdded();
    onClose();
  };

  return (
    <>
      <UploadSheet isOpen={isOpen} onClose={close} uploads={uploads} queue={queue} />
      {!isOpen && (isUploading || failed > 0) && (
        <button
          type="button"
          onClick={onOpen}
          className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex h-12 items-center gap-2.5 rounded-full bg-foreground px-5 font-semibold text-background shadow-lg outline-offset-3 focus-visible:outline-3 focus-visible:outline-ring motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 md:right-6 md:bottom-6"
        >
          {isUploading ? (
            <>
              <LoaderCircle aria-hidden className="size-5 motion-safe:animate-spin" />
              Added {added} of {total}
            </>
          ) : (
            <>
              <TriangleAlert aria-hidden className="size-5" />
              {photos(failed)} not added
            </>
          )}
        </button>
      )}
    </>
  );
}
