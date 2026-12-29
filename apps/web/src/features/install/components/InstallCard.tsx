import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/use-media-query';
import { acceptInstallOffer, useHasInstallOffer } from '../install-offer';
import { countVisit, hasDeclined, rememberDeclined } from '../visits';

/** Offers to put WearCircle on the home screen: on phones, from the second visit, and only once. */
export function InstallCard() {
  const hasOffer = useHasInstallOffer();
  const isPhone = useMediaQuery('(pointer: coarse)');
  const [isWelcome, setIsWelcome] = useState(() => countVisit() > 1 && !hasDeclined());
  if (!hasOffer || !isPhone || !isWelcome) return null;

  const close = () => {
    rememberDeclined();
    setIsWelcome(false);
    // The buttons are gone now, and the keyboard needs a place to be
    document.querySelector('main')?.focus({ preventScroll: true });
  };
  const install = () => {
    close();
    void acceptInstallOffer();
  };

  return (
    <section aria-labelledby="install-title" className="space-y-4 rounded-3xl border p-6">
      <div className="space-y-1">
        <h2 id="install-title" className="display text-3xl">
          Keep WearCircle on your phone
        </h2>
        <p className="text-muted-foreground">It opens from your home screen, like any other app.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={install} className="rounded-full px-6 text-base">
          Install
        </Button>
        <Button size="lg" variant="ghost" onClick={close} className="rounded-full px-5 text-base">
          Not now
        </Button>
      </div>
    </section>
  );
}
