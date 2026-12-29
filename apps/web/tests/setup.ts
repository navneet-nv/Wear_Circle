import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { toast } from 'sonner';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { server } from './helpers/server';

// Drawing a large page for the first time can take several seconds on a busy machine. Only a test
// that fails waits this long.
configure({ asyncUtilTimeout: 8000 });

// Made by a build plugin, for a service worker that jsdom does not have
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({ needRefresh: [false], updateServiceWorker: () => Promise.resolve() }),
}));

// Browser features that jsdom does not have. Nothing is ever "in view", so animations stay off,
// and there is no WebGL, which is also what an old phone reports.
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('IntersectionObserver', ObserverStub);
vi.stubGlobal('ResizeObserver', ObserverStub);
vi.stubGlobal('matchMedia', (media: string) => ({
  media,
  matches: false,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
}));
HTMLCanvasElement.prototype.getContext = () => null;
vi.stubGlobal('scrollTo', () => undefined);
// Menus and dialogs from Radix use these
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;

// An unmocked request is a bug: tests never touch the network
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  // Messages live outside React: the next page would show those of the test before it
  toast.dismiss();
  server.resetHandlers();
});
afterAll(() => server.close());
