import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { WARDROBE_PATH } from '@/features/wardrobe/navigation';
import { Garment } from '@/garments/Garment';

/** Shown until the wardrobe has enough for a single outfit. */
export function WardrobeGate({ gap }: { gap: string }) {
  return (
    <div className="grid min-h-[70dvh] grid-cols-[minmax(0,1fr)] content-center justify-items-center gap-6 text-center">
      <div aria-hidden className="flex items-end justify-center gap-3">
        <Garment name="blazer" color="#24335f" className="h-36 -rotate-3 sm:h-44" />
        <Garment name="trousers" color="#3b3f4a" className="h-36 rotate-3 sm:h-44" />
        <Garment name="oxfords" color="#6b3a22" trim="#c08a5e" className="h-14 sm:h-20" />
      </div>
      <div className="max-w-md space-y-3">
        <h1 className="display text-5xl sm:text-6xl">Almost ready for outfit ideas</h1>
        <p className="text-lg text-muted-foreground">
          Add {gap} first. Then WearCircle can put outfits together from what you own.
        </p>
      </div>
      <Button asChild size="lg" className="h-12 rounded-full px-6 text-lg">
        <Link to={WARDROBE_PATH} viewTransition>
          Go to your wardrobe
        </Link>
      </Button>
    </div>
  );
}
