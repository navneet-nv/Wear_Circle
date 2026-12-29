import { useQueryClient } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/app/ErrorBoundary';
import { routes } from '../src/app/router';
import { SessionProviders } from '../src/app/SessionProviders';
import { loadPagesFirst } from './helpers/load-pages';
import { server } from './helpers/server';

const auth = vi.hoisted(() => ({
  current: { isLoaded: true, isSignedIn: false, userId: null as string | null },
}));
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({ ...auth.current, getToken: () => Promise.resolve('t') }),
  ClerkFailed: () => null,
  UserButton: () => null,
  SignIn: () => <p>Clerk sign-in form</p>,
  SignUp: () => <p>Clerk sign-up form</p>,
}));

loadPagesFirst();

const signIn = (userId: string) => (auth.current = { isLoaded: true, isSignedIn: true, userId });
beforeEach(() => {
  auth.current = { isLoaded: true, isSignedIn: false, userId: null };
  vi.stubEnv('VITE_API_URL', 'http://api.test');
  vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_x');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function visit(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('protected routes', () => {
  it('sends signed-out visitors to sign-in and remembers the page', async () => {
    const router = visit('/app/wardrobe?slot=top');
    expect(await screen.findByText('Clerk sign-in form')).toBeInTheDocument();
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('redirect_url')).toBe('/app/wardrobe?slot=top');
  });

  it('shows neither the page nor sign-in while the session is unknown', async () => {
    auth.current = { isLoaded: false, isSignedIn: false, userId: null };
    visit('/app/wardrobe');
    expect(
      await screen.findByRole('status', { name: 'Checking your session' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('explains itself when the installed app opens without a connection', async () => {
    auth.current = { isLoaded: false, isSignedIn: false, userId: null };
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    visit('/app/wardrobe');
    expect(await screen.findByRole('alert')).toHaveTextContent('You are offline');
  });

  it('shows the page and marks it in the navigation when signed in', async () => {
    signIn('user_a');
    server.use(
      http.get('http://api.test/items', () => HttpResponse.json({ data: [], nextCursor: null })),
    );
    visit('/app/wardrobe');
    expect(await screen.findByRole('heading', { name: 'Wardrobe' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(4);
    expect(within(nav).getByRole('link', { name: 'Wardrobe' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

it('says so while there is no connection, and stops when it is back', async () => {
  signIn('user_a');
  server.use(
    http.get('http://api.test/items', () => HttpResponse.json({ data: [], nextCursor: null })),
  );
  visit('/app/wardrobe');
  await screen.findByRole('heading', { name: 'Wardrobe' });
  expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument();
  const connection = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  act(() => void window.dispatchEvent(new Event('offline')));
  expect(screen.getByText(/You are offline/)).toBeInTheDocument();
  connection.mockReturnValue(true);
  act(() => void window.dispatchEvent(new Event('online')));
  expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument();
});

it('explains missing settings instead of showing a blank page', async () => {
  vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', '');
  visit('/sign-in');
  expect(await screen.findByText('VITE_CLERK_PUBLISHABLE_KEY')).toBeInTheDocument();
});

it('gives each user a separate cache', () => {
  function Probe() {
    const cache = useQueryClient();
    const seen = cache.getQueryData<string>(['me']) ?? 'empty';
    if (auth.current.userId === 'user_a') cache.setQueryData(['me'], 'data of A');
    return <p>{seen}</p>;
  }
  const tree = (): ReactNode => (
    <SessionProviders apiUrl="http://api.test">
      <Probe />
    </SessionProviders>
  );
  signIn('user_a');
  const { rerender } = render(tree());
  rerender(tree());
  expect(screen.getByText('data of A')).toBeInTheDocument();

  signIn('user_b');
  rerender(tree());
  expect(screen.getByText('empty')).toBeInTheDocument();
});

it('forgets the photos on this device when their owner signs out', () => {
  const forget = vi.fn((name: string) => Promise.resolve(name.length > 0));
  Object.assign(window, { caches: { delete: forget } });
  const tree = () => (
    <SessionProviders apiUrl="http://api.test">
      <p>The app</p>
    </SessionProviders>
  );
  // Still finding out who it is, which is also what being offline looks like
  auth.current = { isLoaded: false, isSignedIn: false, userId: null };
  const { rerender, unmount } = render(tree());
  signIn('user_a');
  rerender(tree());
  expect(forget).not.toHaveBeenCalled();

  auth.current = { isLoaded: false, isSignedIn: false, userId: null };
  rerender(tree());
  expect(forget).toHaveBeenCalledExactlyOnceWith('clothes-photos');
  unmount();

  // Signed out somewhere else, while the app was closed
  auth.current = { isLoaded: true, isSignedIn: false, userId: null };
  render(tree());
  expect(forget).toHaveBeenCalledTimes(2);
  Reflect.deleteProperty(window, 'caches');
});

it('replaces a crashed app with a friendly message', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const Broken = () => {
    throw new Error('secret internals');
  };
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('secret internals');
});
