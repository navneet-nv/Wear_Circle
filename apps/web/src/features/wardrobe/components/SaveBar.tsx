import { Button } from '@/components/ui/button';

type Props = { isSaving: boolean; onDiscard: () => void };

/** Stays in view while there is something to save, above the navigation bar on phones. */
export function SaveBar({ isSaving, onDiscard }: Props) {
  return (
    <div
      data-save-bar
      role="region"
      aria-label="Unsaved changes"
      className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-end gap-2 rounded-2xl border bg-popover p-3 shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 md:bottom-4"
    >
      <p className="mr-auto pl-1 font-medium max-[24rem]:sr-only">Unsaved changes</p>
      <Button
        type="button"
        variant="ghost"
        size="lg"
        disabled={isSaving}
        onClick={onDiscard}
        className="text-base max-[24rem]:flex-1"
      >
        Discard
      </Button>
      <Button
        type="submit"
        size="lg"
        disabled={isSaving}
        className="px-6 text-base max-[24rem]:flex-1"
      >
        {isSaving ? 'Saving…' : 'Save'}
      </Button>
    </div>
  );
}
