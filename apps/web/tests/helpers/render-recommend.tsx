import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, Link, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from '../../src/components/ui/sonner';
import { HistoryPage } from '../../src/features/history/pages/HistoryPage';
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

/** The question, the answer and the history, next to another page. */
export function renderRecommend(address = '', start = '/app/recommend') {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  const router = createMemoryRouter(
    [
      {
        Component: Layout,
        children: [
          { path: '/app/recommend', Component: RecommendPage },
          { path: '/app/recommend/:recommendationId', Component: AnswerPage },
          { path: '/app/history', Component: HistoryPage },
          { path: '/other', element: <p>Somewhere else</p> },
        ],
      },
    ],
    { initialEntries: [`${start}${address}`] },
  );
  render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
      <Toaster />
    </ApiClientContext>,
  );
  return {
    path: () => router.state.location.pathname,
    search: () => router.state.location.search,
  };
}
