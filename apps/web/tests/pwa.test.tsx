import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pwaOptions } from '../pwa.config';
import { UpdateBanner } from '../src/app/UpdateBanner';
import { InstallCard } from '../src/features/install/components/InstallCard';
import { listenForInstallOffer } from '../src/features/install/install-offer';

type Options = { onRegisteredSW?: (url: string, registration: { update: () => unknown }) => void };
const worker = vi.hoisted(() => ({
  isReady: false,
  options: undefined as Options | undefined,
  update: vi.fn(() => Promise.resolve()),
}));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options: Options) => {
    worker.options = options;
    return { needRefresh: [worker.isReady], updateServiceWorker: worker.update };
  },
}));

const file = (name: string) => readFileSync(path.resolve(import.meta.dirname, '..', name));

beforeEach(() => {
  worker.isReady = false;
  worker.update.mockClear();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('what the service worker keeps', () => {
  const rules = pwaOptions.workbox.runtimeCaching;
  const isKept = (url: string) => rules.some(({ urlPattern }) => urlPattern.exec(url)?.index === 0);
  const photos = 'https://res.cloudinary.com/some-cloud/image/upload';

  it('keeps small photos of clothes', () => {
    expect(isKept(`${photos}/c_fill,g_auto,w_400,h_500,f_auto,q_auto/wearwise/dev/a/b`)).toBe(true);
  });

  it('never keeps personal answers, sessions or full photos', () => {
    const others = [
      'https://wearcircle-api.onrender.com/api/v1/me',
      'https://wearcircle-api.onrender.com/api/v1/items?slot=top',
      'http://localhost:4000/api/v1/recommendations',
      'http://localhost:5173/api/v1/items',
      'https://api.cloudinary.com/v1_1/some-cloud/image/upload',
      'https://some-app.clerk.accounts.dev/v1/client',
      `${photos}/wearwise/dev/a/b`,
      `https://wearcircle-api.onrender.com/api/v1/items?next=${photos}/c_fill,w_400/x`,
    ];
    expect(others.filter(isKept)).toEqual([]);
  });

  it('keeps no failed answers, and not without end', () => {
    expect(rules).toHaveLength(1);
    expect(rules[0]?.options.cacheableResponse.statuses).toEqual([200]);
    expect(rules[0]?.options.expiration.maxEntries).toBe(300);
  });

  it('may fetch those photos under our security policy', () => {
    // Photos are images to the page, but connections to the service worker
    const connections = /connect-src ([^;]+)/.exec(file('vercel.json').toString())?.[1];
    expect(connections?.split(' ')).toContain('https://res.cloudinary.com');
  });

  it('answers with the app for its pages, and leaves real files alone', () => {
    const isFile = (address: string) =>
      pwaOptions.workbox.navigateFallbackDenylist.some((pattern) => pattern.test(address));
    expect(isFile('/app/wardrobe?slot=top')).toBe(false);
    expect(isFile('/sign-in?redirect_url=%2Fapp%2Fwardrobe&token=a.b.c')).toBe(false);
    expect(isFile('/robots.txt')).toBe(true);
    expect(isFile('/.well-known/assetlinks.json')).toBe(true);
  });
});

it('has every icon it promises, in that size', () => {
  for (const { src, sizes } of pwaOptions.manifest.icons) {
    const png = file(`public${src}`);
    // The width and height are at a fixed place in every PNG
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
});

describe('a new version', () => {
  it('is offered, and starts only when the user agrees', async () => {
    const { rerender } = render(<UpdateBanner />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    worker.isReady = true;
    rerender(<UpdateBanner />);
    expect(screen.getByRole('status')).toHaveTextContent('A new version of WearCircle is ready.');
    expect(worker.update).not.toHaveBeenCalled();
    Object.assign(navigator, { serviceWorker: { controller: {} } });
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(worker.update).toHaveBeenCalledOnce();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('is looked for when the app comes back after an hour, not sooner', () => {
    vi.useFakeTimers();
    const update = vi.fn(() => Promise.resolve());
    render(<UpdateBanner />);
    act(() => worker.options?.onRegisteredSW?.('/sw.js', { update }));
    const comeBack = (minutes: number) => {
      vi.setSystemTime(Date.now() + minutes * 60_000);
      fireEvent(document, new Event('visibilitychange'));
    };
    comeBack(40);
    expect(update).not.toHaveBeenCalled();
    comeBack(25);
    expect(update).toHaveBeenCalledOnce();
    comeBack(5);
    expect(update).toHaveBeenCalledOnce();
  });
});

describe('the offer to install', () => {
  const prompt = vi.fn(() => Promise.resolve());
  const HOUR = 60 * 60 * 1000;
  listenForInstallOffer();

  /** Chrome's offer, on a phone, on the visit with this number. */
  function visit(count: number) {
    if (count > 1) {
      const before = { count: count - 1, lastAt: Date.now() - HOUR };
      localStorage.setItem('wearcircle.visits', JSON.stringify(before));
    }
    const phone = window.matchMedia('(pointer: coarse)');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...phone, matches: true });
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
    window.dispatchEvent(event);
    const { unmount } = render(<InstallCard />);
    return { event, unmount };
  }
  const card = () => screen.queryByRole('region', { name: 'Keep WearCircle on your phone' });

  beforeEach(() => prompt.mockClear());

  it('waits for the second visit', () => {
    const { event, unmount } = visit(1);
    expect(card()).not.toBeInTheDocument();
    // Nor does the browser ask by itself
    expect(event.defaultPrevented).toBe(true);
    unmount();
    // Looking at another page and coming back is still the first visit
    render(<InstallCard />);
    expect(card()).not.toBeInTheDocument();
  });

  it('opens the question of the browser on the second visit', async () => {
    visit(2);
    expect(card()).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Install' }));
    expect(prompt).toHaveBeenCalledOnce();
    expect(card()).not.toBeInTheDocument();
  });

  it('takes no for an answer', async () => {
    const { unmount } = visit(2);
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(card()).not.toBeInTheDocument();
    expect(prompt).not.toHaveBeenCalled();
    unmount();
    visit(3);
    expect(card()).not.toBeInTheDocument();
  });

  it('is gone once the app is installed', () => {
    visit(2);
    act(() => void window.dispatchEvent(new Event('appinstalled')));
    expect(card()).not.toBeInTheDocument();
  });
});
