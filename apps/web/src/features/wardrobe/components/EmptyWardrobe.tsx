import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Garment } from '@/garments/Garment';
import { PhotoTips } from './PhotoTips';

/** The first thing a new user sees here: what to do, and how to take photos that work. */
export function EmptyWardrobe({ onAdd }: { onAdd: () => void }) {
  return (
    <section className="grid items-center gap-6 md:min-h-[75dvh] md:grid-cols-2 lg:gap-14">
      <div
        aria-hidden
        className="viewfinder-frame flex size-52 items-center justify-center justify-self-center rounded-3xl bg-secondary md:size-auto md:aspect-square md:w-full md:max-w-md"
      >
        <Garment name="kurta" color="#d6186c" trim="#ffd35c" className="h-full md:h-4/5" />
      </div>
      <div className="space-y-6">
        <div className="space-y-3">
          <h2 className="display text-5xl sm:text-6xl">Add your first items</h2>
          <p className="max-w-md text-lg text-muted-foreground">
            Take a photo of each piece you own. WearCircle works out what it is, its colours and
            when to wear it.
          </p>
        </div>
        <Button
          size="lg"
          onClick={onAdd}
          className="h-12 w-full rounded-full px-6 text-lg sm:w-auto"
        >
          <Plus aria-hidden className="size-5" /> Add clothes
        </Button>
        <PhotoTips />
      </div>
    </section>
  );
}
