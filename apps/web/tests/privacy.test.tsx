import { CURRENT_POLICY, type DataExport, type Me, type UpdateMe } from '@wearcircle/shared';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../src/app/router';
import { CONTACT_EMAIL } from '../src/features/legal/contact';
import { API_URL, me, problem } from './helpers/fixtures';
import { loadPagesFirst } from './helpers/load-pages';
import { server } from './helpers/server';

const signOut = vi.hoisted(() => vi.fn<(options: object) => Promise<void>>());
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({
    isLoaded: true,
    isSignedIn: true,
    userId: 'user_a',
    getToken: () => Promise.resolve('t'),
    signOut,
  }),
  ClerkFailed: () => null,
  UserButton: () => null,
}));

loadPagesFirst();

// jsdom cannot load another page
const openFresh = vi.hoisted(() => vi.fn<(address: string) => void>());
vi.mock('../src/lib/open-fresh', () => ({ openFresh }));

let current: Me;
let sent: UpdateMe[];
const slots = { top: 0, bottom: 0, one_piece: 0, outerwear: 0, footwear: 0, accessory: 0 };

beforeEach(() => {
  signOut.mockReset().mockResolvedValue(undefined);
  openFresh.mockReset();
  current = { ...me, consent: null };
  sent = [];
  vi.stubEnv('VITE_API_URL', API_URL);
  vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', 'pk_test_x');
  server.use(
    http.get(`${API_URL}/me`, () => HttpResponse.json(current)),
    http.get(`${API_URL}/items`, () => HttpResponse.json({ data: [], nextCursor: null })),
    http.get(`${API_URL}/items/summary`, () => HttpResponse.json({ total: 0, slots })),
    http.patch(`${API_URL}/me`, async ({ request }) => {
      const patch = (await request.json()) as UpdateMe;
      sent.push(patch);
      current = {
        ...current,
        ...(patch.consent && {
          consent: { ...patch.consent, acceptedAt: '2026-12-29T00:00:00.000Z' },
        }),
        ...(patch.onboardingCompleted && { onboardingCompletedAt: '2026-12-29T00:00:00.000Z' }),
      };
      return HttpResponse.json(current);
    }),
  );
});
afterEach(() => vi.unstubAllEnvs());

function visit(address: string) {
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  render(<RouterProvider router={router} />);
  return { address: () => router.state.location.pathname + router.state.location.search };
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const box = () => screen.getByRole('checkbox', { name: /I am 18 or older/ });
const agreement = { consent: { policyVersion: CURRENT_POLICY } };

describe('agreeing to the privacy policy', () => {
  it('comes before every page, and leads to the page that was asked for', async () => {
    const { address } = visit('/app/wardrobe?slot=top');
    await title('Before you go on');
    expect(screen.queryByRole('heading', { name: 'Wardrobe' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add clothes' })).not.toBeInTheDocument();
    // Never ticked in advance
    expect(box()).not.toBeChecked();

    await press('Continue');
    expect(screen.getByText(/Please agree first/)).toBeInTheDocument();
    expect(box()).toHaveFocus();
    expect(sent).toEqual([]);

    await userEvent.click(box());
    expect(screen.queryByText(/Please agree first/)).not.toBeInTheDocument();
    await press('Continue');
    expect(await title('Wardrobe')).toBeInTheDocument();
    expect(sent).toEqual([agreement]);
    expect(address()).toBe('/app/wardrobe?slot=top');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('is asked again when the text has changed, and only then', async () => {
    current = { ...me, consent: { acceptedAt: me.createdAt, policyVersion: 'an older one' } };
    const { unmount } = render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/app/wardrobe'] })} />,
    );
    await title('Our privacy policy has changed');
    unmount();
    current = me;
    visit('/app/wardrobe');
    await title('Wardrobe');
  });

  it('is part of the first welcome step, which cannot be jumped over', async () => {
    current = { ...me, onboardingCompletedAt: null, consent: null };
    visit('/app/welcome?step=3');
    await title('Welcome to WearCircle');
    await press('Skip for now');
    expect(screen.getByText(/Please agree first/)).toBeInTheDocument();
    await press('Continue');
    expect(sent).toEqual([]);

    await userEvent.click(box());
    await press('Continue');
    await title('What is your style?');
    expect(sent).toEqual([expect.objectContaining({ name: 'Asha', ...agreement })]);
    await press('Back');
    await title('Welcome to WearCircle');
    expect(screen.queryByRole('checkbox', { name: /18 or older/ })).not.toBeInTheDocument();
  });

  it('is saved when the welcome steps are skipped', async () => {
    current = { ...me, onboardingCompletedAt: null, consent: null };
    // The home page sends new users there, without asking twice
    const { address } = visit('/app');
    await title('Welcome to WearCircle');
    await userEvent.click(box());
    await press('Skip for now');
    await title('Hello, Asha');
    expect(address()).toBe('/app');
    expect(sent).toEqual([{ onboardingCompleted: true, ...agreement }]);
  });

  it('is not needed to get or delete the data', async () => {
    visit('/app/profile');
    // By now it is known that this user has not agreed
    await screen.findByLabelText('Your name');
    expect(screen.getByRole('button', { name: 'Download my data' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeEnabled();
  });
});

describe('downloading the data', () => {
  const data: DataExport = {
    exportedAt: '2026-12-29T10:00:00.000Z',
    account: me,
    items: [],
    recommendations: [],
    wearLogs: [],
  };
  let saved: { name: string; content: Promise<string> }[];

  beforeEach(() => {
    current = me;
    saved = [];
    let blob = new Blob();
    URL.createObjectURL = (source: Blob) => ((blob = source), 'blob:sample');
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ name: this.download, content: blob.text() });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('saves one file with everything in it', async () => {
    server.use(http.get(`${API_URL}/me/export`, () => HttpResponse.json(data)));
    visit('/app/profile');
    await title('Profile');
    await press('Download my data');
    expect(await screen.findByText('Your data is in your downloads')).toBeInTheDocument();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.name).toMatch(/^wearcircle-\d{4}-\d\d-\d\d\.json$/);
    expect(JSON.parse((await saved[0]?.content) ?? '')).toEqual(data);
  });

  it('explains the daily limit', async () => {
    const text = 'You have used all 3 downloads of your data for today.';
    server.use(
      http.get(`${API_URL}/me/export`, () =>
        HttpResponse.json(problem(429, text), { status: 429 }),
      ),
    );
    visit('/app/profile');
    await title('Profile');
    await press('Download my data');
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(saved).toEqual([]);
  });
});

describe('deleting the account', () => {
  let deletions = 0;
  const answerWith = (answer: () => Response) =>
    server.use(
      http.delete(`${API_URL}/me`, () => {
        deletions += 1;
        return answer() as HttpResponse<null>;
      }),
    );
  const open = async () => {
    visit('/app/profile');
    await title('Profile');
    await press('Delete my account');
    return screen.getByLabelText('Type DELETE to confirm');
  };
  const confirm = () => screen.getByRole('button', { name: 'Delete everything' });

  beforeEach(() => {
    current = me;
    deletions = 0;
    answerWith(() => HttpResponse.json({}, { status: 202 }));
  });

  it('says goodbye, also when signing out fails', async () => {
    signOut.mockRejectedValue(new Error('no connection'));
    await userEvent.type(await open(), 'DELETE');
    await userEvent.click(confirm());
    await waitFor(() => expect(openFresh).toHaveBeenCalledWith('/delete-account?done'));
  });

  it('needs the word, then signs out and says what happens', async () => {
    const field = await open();
    expect(confirm()).toBeDisabled();
    await userEvent.type(field, 'DELET{Enter}');
    expect(confirm()).toBeDisabled();
    expect(deletions).toBe(0);
    await userEvent.type(field, 'E');
    await userEvent.click(confirm());
    await waitFor(() =>
      expect(signOut).toHaveBeenCalledExactlyOnceWith({ redirectUrl: '/delete-account?done' }),
    );
    await waitFor(() => expect(openFresh).toHaveBeenCalledWith('/delete-account?done'));
    expect(deletions).toBe(1);
  });

  it('forgives small letters and a space, as phones add them', async () => {
    await userEvent.type(await open(), 'Delete ');
    expect(confirm()).toBeEnabled();
  });

  it('forgets the word when the dialog is closed', async () => {
    await userEvent.type(await open(), 'DELETE');
    await press('Keep my account');
    await press('Delete my account');
    expect(screen.getByLabelText('Type DELETE to confirm')).toHaveValue('');
    expect(deletions).toBe(0);
  });

  it('stays signed in when it did not work', async () => {
    answerWith(() => HttpResponse.json(problem(400, 'Not possible now.'), { status: 400 }));
    await userEvent.type(await open(), 'DELETE');
    await userEvent.click(confirm());
    expect(await screen.findByText('Not possible now.')).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
    expect(openFresh).not.toHaveBeenCalled();
  });

  it('goes on when an earlier try had worked after all', async () => {
    const closed = { ...problem(403, 'Closed.'), type: 'urn:wearcircle:problem:account-deleted' };
    answerWith(() => HttpResponse.json(closed, { status: 403 }));
    await userEvent.type(await open(), 'DELETE');
    await userEvent.click(confirm());
    await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
  });
});

describe('the public pages', () => {
  // They must open for everybody, so nothing of the sign-in may be needed
  beforeEach(() => vi.stubEnv('VITE_CLERK_PUBLISHABLE_KEY', ''));

  it.each([
    ['/privacy', 'Privacy'],
    ['/terms', 'Terms'],
    ['/delete-account', 'Delete your WearCircle account'],
    ['/delete-account?done', 'Your account is closed'],
  ])('%s opens without an account and links to the others', async (address, name) => {
    visit(address);
    await title(name);
    const links = screen.getByRole('navigation', { name: 'Legal' }).querySelectorAll('a');
    expect([...links].map((link) => link.getAttribute('href'))).toEqual([
      '/privacy',
      '/terms',
      '/delete-account',
    ]);
  });

  it('names every company that gets data', async () => {
    visit('/privacy');
    await title('Privacy');
    for (const name of ['Clerk', 'Cloudinary', 'OpenAI', 'MongoDB Atlas', 'Render', 'Vercel'])
      expect(screen.getAllByText(name, { selector: 'strong' })).toHaveLength(1);
  });

  it.each(['/privacy', '/terms', '/delete-account'])(
    '%s says where to write to',
    async (address) => {
      visit(address);
      expect(await screen.findByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute(
        'href',
        `mailto:${CONTACT_EMAIL}`,
      );
    },
  );

  it('are linked from the landing page', async () => {
    visit('/');
    const link = await screen.findByRole('link', { name: 'Privacy' });
    await userEvent.click(link);
    await title('Privacy');
  });
});
