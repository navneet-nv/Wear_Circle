import { WifiOff } from 'lucide-react';
import { useOnline } from '@/hooks/use-online';

/** Explains why nothing new loads. Everything continues by itself when the connection is back. */
export function OfflineBanner() {
  const isOnline = useOnline();
  return (
    <div role="status" className="md:col-span-2">
      {!isOnline && (
        <p className="flex items-center justify-center gap-2 bg-foreground px-4 py-2.5 text-center leading-snug font-medium text-background">
          <WifiOff aria-hidden className="size-5 shrink-0" />
          <span className="pt-0.5">
            You are offline. New things load when the connection is back.
          </span>
        </p>
      )}
    </div>
  );
}
