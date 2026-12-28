import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, Link, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from '../../src/components/ui/sonner';
import { UploadProvider } from '../../src/features/wardrobe/components/UploadProvider';
import { DeletedItemsPage } from '../../src/features/wardrobe/pages/DeletedItemsPage';
import { ItemPage } from '../../src/features/wardrobe/pages/ItemPage';
import { WardrobePage } from '../../src/features/wardrobe/pages/WardrobePage';
import { createApiClient } from '../../src/lib/api-client';
import { ApiClientContext } from '../../src/lib/api-client-context';
import { createQueryClient } from '../../src/lib/query-client';
import { API_URL } from './fixtures';

const Layout = () => (
  <UploadProvider>
    <Link to="/other">Another page</Link>
    <Outlet />
  </UploadProvider>
);

/** The wardrobe as it sits in the app: below the upload panel, next to other pages. */
export function renderWardrobe(address = '') {
  const api = createApiClient({ baseUrl: API_URL, getToken: () => Promise.resolve('t') });
  const router = createMemoryRouter(
    [
      {
        Component: Layout,
        children: [
          { path: '/app/wardrobe', Component: WardrobePage },
          { path: '/app/wardrobe/deleted', Component: DeletedItemsPage },
          { path: '/app/wardrobe/:itemId', Component: ItemPage },
          { path: '/other', element: <p>Somewhere else</p> },
        ],
      },
    ],
    { initialEntries: [`/app/wardrobe${address}`] },
  );
  const view = render(
    <ApiClientContext value={api}>
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>
      <Toaster />
    </ApiClientContext>,
  );
  return {
    ...view,
    search: () => router.state.location.search,
    path: () => router.state.location.pathname,
  };
}
