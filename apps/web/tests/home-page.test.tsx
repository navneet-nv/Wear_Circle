import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { HomePage } from '../src/features/home/HomePage';
import { createApiClient } from '../src/lib/api-client';
import { ApiClientContext } from '../src/lib/api-client-context';
import { createQueryClient } from '../src/lib/query-client';
import { API_URL, me, problem } from './helpers/fixtures';
import { server } from './helpers/server';

function renderHome() {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter>
          <HomePage />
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
