import { useSyncExternalStore } from 'react';

/** Chrome's offer to install the app. Other browsers do not have it, and neither do the DOM types. */
type InstallOffer = Event & { prompt: () => Promise<unknown> };

let offer: InstallOffer | null = null;
const listeners = new Set<() => void>();

function set(next: InstallOffer | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

const isOffer = (event: Event): event is InstallOffer => 'prompt' in event;

/** Chrome makes its offer once, often before the page is drawn, so this has to start with the app. */
export function listenForInstallOffer(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!isOffer(event)) return;
    // We ask ourselves, at a better moment
    event.preventDefault();
    set(event);
  });
  window.addEventListener('appinstalled', () => set(null));
}

/** Opens the question of the browser. An offer works only once. */
export async function acceptInstallOffer(): Promise<void> {
  const current = offer;
  set(null);
  await current?.prompt();
}

export function useHasInstallOffer(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => offer !== null,
  );
}
