import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, expect, it } from 'vitest';
import { HomePage } from '../src/features/home/HomePage';
import { createApiClient } from '../src/lib/api-client';
import { ApiClientContext } from '../src/lib/api-client-context';
import { createQueryClient } from '../src/lib/query-client';
import { API_URL, me, problem } from './helpers/fixtures';
import { server } from './helpers/server';

const slots = { top: 0, bottom: 2, one_piece: 0, outerwear: 0, footwear: 1, accessory: 0 };
beforeEach(() => {
  server.use(http.get(`${API_URL}/items/summary`, () => HttpResponse.json({ total: 3, slots })));
});

function renderHome() {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route path="/app" element={<HomePage />} />
            <Route path="/app/welcome" element={<p>The welcome steps</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </ApiClientContext>,
  );
}

it('shows a loading state, then greets the user', async () => {
  server.use(http.get(`${API_URL}/me`, () => HttpResponse.json(me)));
  renderHome();
  expect(screen.getByRole('status', { name: 'Loading your account' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Hello, Asha' })).toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  // How far it is to the first outfit
  expect(await screen.findByRole('region', { name: 'Your progress' })).toHaveTextContent(
    '1 more item unlocks outfit ideas. You still need a top.',
  );
});

it('sends new users to the welcome steps first', async () => {
  const newcomer = { ...me, onboardingCompletedAt: null };
  server.use(http.get(`${API_URL}/me`, () => HttpResponse.json(newcomer)));
  renderHome();
  expect(await screen.findByText('The welcome steps')).toBeInTheDocument();
});

it('shows no progress once an outfit is possible', async () => {
  const enough = { total: 4, slots: { ...slots, top: 1 } };
  server.use(
    http.get(`${API_URL}/me`, () => HttpResponse.json(me)),
    http.get(`${API_URL}/items/summary`, () => HttpResponse.json(enough)),
  );
  renderHome();
  await screen.findByRole('heading', { name: 'Hello, Asha' });
  expect(screen.queryByRole('region', { name: 'Your progress' })).not.toBeInTheDocument();
});

it('explains a failure and recovers with "Try again"', async () => {
  server.use(
    http.get(`${API_URL}/me`, () => HttpResponse.json(problem(404, 'Not here.'), { status: 404 }), {
      once: true,
    }),
    http.get(`${API_URL}/me`, () => HttpResponse.json(me)),
  );
  renderHome();
  expect(await screen.findByRole('alert')).toHaveTextContent('Not here.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'Hello, Asha' })).toBeInTheDocument();
});
