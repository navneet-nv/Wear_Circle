import { QueryClientProvider } from '@tanstack/react-query';
import type { Me, UpdateMe } from '@wearcircle/shared';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '../src/components/ui/sonner';
import { WelcomePage } from '../src/features/onboarding/WelcomePage';
import { ProfilePage } from '../src/features/settings/pages/ProfilePage';
import { OpenUploadsContext } from '../src/features/wardrobe/hooks/use-open-uploads';
import { createApiClient } from '../src/lib/api-client';
import { ApiClientContext } from '../src/lib/api-client-context';
import { createQueryClient } from '../src/lib/query-client';
import { API_URL, me, problem } from './helpers/fixtures';
import { server } from './helpers/server';

vi.mock('@clerk/react', () => ({ useAuth: () => ({ signOut: () => Promise.resolve() }) }));

let current: Me;
let sent: UpdateMe[];
const openUploads = vi.fn();

beforeEach(() => {
  current = { ...me, onboardingCompletedAt: null };
  sent = [];
  openUploads.mockClear();
  server.use(
    http.get(`${API_URL}/me`, () => HttpResponse.json(current)),
    http.patch(`${API_URL}/me`, async ({ request }) => {
      const patch = (await request.json()) as UpdateMe;
      sent.push(patch);
      const { city, ...profile } = patch.profile ?? {};
      const next: Me['profile'] = { ...current.profile };
      for (const [key, value] of Object.entries(profile)) Object.assign(next, { [key]: value });
      if (city === null) delete next.city;
      else if (city) next.city = city;
      current = {
        ...current,
        name: patch.name ?? current.name,
        profile: next,
        ...(patch.onboardingCompleted && { onboardingCompletedAt: '2026-12-29T00:00:00.000Z' }),
      };
      return HttpResponse.json(current);
    }),
  );
});

function visit(address: string) {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  const router = createMemoryRouter(
    [
      { path: '/app', element: <p>Home</p> },
      { path: '/app/welcome', Component: WelcomePage },
      { path: '/app/profile', Component: ProfilePage },
      { path: '/app/wardrobe', element: <p>The wardrobe</p> },
    ],
    { initialEntries: [address] },
  );
  render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <OpenUploadsContext value={openUploads}>
          <RouterProvider router={router} />
        </OpenUploadsContext>
      </QueryClientProvider>
      <Toaster />
    </ApiClientContext>,
  );
  return { address: () => router.state.location.pathname + router.state.location.search };
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const pick = (role: 'radio' | 'checkbox', name: string) =>
  userEvent.click(screen.getByRole(role, { name }));
const title = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('the welcome steps', () => {
  it('save each step and end in the wardrobe', async () => {
    const { address } = visit('/app/welcome');
    await title('Welcome to WearCircle');
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Your name'));
    await userEvent.type(screen.getByLabelText('Your name'), ' Asha R ');
    await pick('radio', 'Womenswear');
    await press('Continue');

    expect(await title('What is your style?')).toHaveFocus();
    expect(address()).toBe('/app/welcome?step=2');
    await userEvent.type(screen.getByLabelText('Your city'), 'Silchar');
    await pick('checkbox', 'Traditional');
    await pick('checkbox', 'Indo-western');
    await pick('checkbox', 'Orange');
    await press('Continue');

    await title('Add your first clothes');
    expect(sent.at(-1)).toEqual({
      name: 'Asha R',
      profile: {
        wardrobeSection: 'womenswear',
        city: 'Silchar',
        stylePrefs: ['traditional', 'indo-western'],
        avoidColors: ['orange'],
      },
    });
    expect(current.onboardingCompletedAt).toBeNull();
    await press('Go to your wardrobe');
    expect(await screen.findByText('The wardrobe')).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({ onboardingCompleted: true });
  });

  it('can be skipped, and saves nothing but that', async () => {
    visit('/app/welcome');
    await title('Welcome to WearCircle');
    await press('Skip for now');
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(sent).toEqual([{ onboardingCompleted: true }]);
  });

  it('go back without losing anything', async () => {
    visit('/app/welcome');
    await title('Welcome to WearCircle');
    await pick('radio', 'Menswear');
    await press('Continue');
    await title('What is your style?');
    await press('Back');
    await title('Welcome to WearCircle');
    expect(screen.getByRole('radio', { name: 'Menswear' })).toBeChecked();
  });

  it('need a name', async () => {
    visit('/app/welcome');
    await title('Welcome to WearCircle');
    await userEvent.clear(screen.getByLabelText('Your name'));
    await press('Continue');
    expect(await screen.findByText('Please tell us what to call you.')).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('open the photo panel, and do not come back after that', async () => {
    visit('/app/welcome?step=3');
    await title('Add your first clothes');
    await press('Add clothes');
    expect(openUploads).toHaveBeenCalledOnce();
    await waitFor(() => expect(current.onboardingCompletedAt).not.toBeNull());
    await press('Add clothes');
    expect(sent).toEqual([{ onboardingCompleted: true }]);
  });

  it('stay at the step when saving fails', async () => {
    server.use(
      http.patch(`${API_URL}/me`, () =>
        HttpResponse.json(problem(400, 'Could not save.'), { status: 400 }),
      ),
    );
    visit('/app/welcome');
    await title('Welcome to WearCircle');
    await press('Continue');
    expect(await screen.findByText('Could not save.')).toBeInTheDocument();
    expect(await title('Welcome to WearCircle')).toBeInTheDocument();
  });

  it.each(['0', '9', 'abc'])('understand the address step=%s', async (step) => {
    visit(`/app/welcome?step=${step}`);
    expect(
      await screen.findByText(step === '9' ? 'Step 3 of 3' : 'Step 1 of 3'),
    ).toBeInTheDocument();
  });
});

describe('the profile', () => {
  it('shows what is stored, and saves changes', async () => {
    const profile = { ...me.profile, city: 'Pune', stylePrefs: ['boho'], avoidColors: ['black'] };
    current = { ...me, profile };
    visit('/app/profile');
    expect(await screen.findByLabelText('Your city')).toHaveValue('Pune');
    // Something that is not among the usual choices is kept too
    expect(screen.getByRole('checkbox', { name: 'Boho' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Black' })).toBeChecked();
    expect(screen.getByText('Signed in as asha@example.test')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await userEvent.clear(screen.getByLabelText('Your city'));
    await pick('checkbox', 'Black');
    await press('Save');
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(sent).toEqual([
      {
        name: 'Asha',
        profile: { wardrobeSection: 'both', city: null, stylePrefs: ['boho'], avoidColors: [] },
      },
    ]);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('offers another try when it cannot be loaded', async () => {
    const refuse = () => HttpResponse.json(problem(400, 'Not now.'), { status: 400 });
    server.use(http.get(`${API_URL}/me`, refuse, { once: true }));
    visit('/app/profile');
    expect(await screen.findByText('Not now.')).toBeInTheDocument();
    await press('Try again');
    expect(await screen.findByLabelText('Your name')).toHaveValue('Asha');
  });
});
