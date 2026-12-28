import { Focus, Plus, Shirt, Sun, Wallpaper } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Garment } from '@/garments/Garment';

const TIPS = [
  { icon: Wallpaper, title: 'Plain background', text: 'A bed sheet or a bare wall is fine.' },
  { icon: Sun, title: 'Good light', text: 'Near a window, without flash.' },
  { icon: Focus, title: 'One item per photo', text: 'A set you wear together counts as one.' },
  { icon: Shirt, title: 'Flat or on a hanger', text: 'So the whole piece can be seen.' },
];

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
            Take a photo of each piece you own. WearWise works out what it is, its colours and when
            to wear it.
          </p>
        </div>
        <Button
          size="lg"
          onClick={onAdd}
          className="h-12 w-full rounded-full px-6 text-lg sm:w-auto"
        >
          <Plus aria-hidden className="size-5" /> Add clothes
        </Button>
        <div>
          <h3 className="font-bold">Photos that work well</h3>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">
            {TIPS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <span className="block leading-snug font-semibold">{title}</span>
                  <span className="text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
