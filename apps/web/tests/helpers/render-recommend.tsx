import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, Link, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AnswerPage } from '../../src/features/recommend/pages/AnswerPage';
import { RecommendPage } from '../../src/features/recommend/pages/RecommendPage';
import { createApiClient } from '../../src/lib/api-client';
import { ApiClientContext } from '../../src/lib/api-client-context';
import { createQueryClient } from '../../src/lib/query-client';
import { API_URL } from './fixtures';

const Layout = () => (
  <>
    <Link to="/other">Another page</Link>
    <Outlet />
  </>
);

/** The question and the answer page, next to another one. */
export function renderRecommend(address = '') {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  const router = createMemoryRouter(
    [
      {
        Component: Layout,
        children: [
          { path: '/app/recommend', Component: RecommendPage },
          { path: '/app/recommend/:recommendationId', Component: AnswerPage },
          { path: '/other', element: <p>Somewhere else</p> },
        ],
      },
    ],
    { initialEntries: [`/app/recommend${address}`] },
  );
  render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ApiClientContext>,
  );
  return { path: () => router.state.location.pathname };
}
