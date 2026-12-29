import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

const HOUR = 60 * 60 * 1000;

/** The browser looks for a new version when a page loads, but an installed app can stay open for days. */
function useHourlyCheck(registration: ServiceWorkerRegistration | undefined) {
  useEffect(() => {
    if (!registration) return;
    let checkedAt = Date.now();
    const check = () => {
      if (Date.now() - checkedAt < HOUR || !navigator.onLine) return;
      checkedAt = Date.now();
      // Failing is fine: there is a next time
      registration.update().catch(() => undefined);
    };
    const timer = setInterval(check, HOUR);
    // Timers stand still while a phone keeps the app in the background
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [registration]);
}

/** Starts the service worker, and offers a new version of the app once it is downloaded. */
export function UpdateBanner() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const {
    needRefresh: [isReady],
    updateServiceWorker,
  } = useRegisterSW({
    // After the page itself has loaded
    immediate: false,
    onRegisteredSW: (_url, registered) => setRegistration(registered),
  });
  useHourlyCheck(registration);

  const refresh = () => {
    void updateServiceWorker();
    // The page reloads when the new version takes over. It cannot take over a page that was loaded
    // without a service worker, for example with Ctrl+Shift+R.
    if (!navigator.serviceWorker.controller) setTimeout(() => window.location.reload(), 1000);
  };

  return (
    <div role="status">
      {isReady && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-secondary px-4 py-2">
          <p className="pt-0.5 leading-snug font-medium">A new version of WearCircle is ready.</p>
          <Button onClick={refresh} className="h-11 rounded-full px-5 text-base">
            Refresh
          </Button>
        </div>
      )}
    </div>
  );
}
