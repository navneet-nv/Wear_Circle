import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { API_URL, problem } from './helpers/fixtures';
import { failedItem, readyItem } from './helpers/items';
import { renderWardrobe } from './helpers/render-wardrobe';
import { server } from './helpers/server';

const DELETED = `${API_URL}/items/deleted`;
const DAY_MS = 24 * 60 * 60 * 1000;
const deletedDaysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MS + 60_000).toISOString();

it('shows how long each item can be restored, and restores one', async () => {
  const kurta = { ...readyItem(), deletedAt: deletedDaysAgo(2) };
  const photo = { ...failedItem(), deletedAt: deletedDaysAgo(6) };
  const restored: unknown[] = [];
  server.use(
    http.get(DELETED, () => HttpResponse.json({ data: [kurta, photo] }), { once: true }),
    http.get(DELETED, () => HttpResponse.json({ data: [photo] })),
    http.post(`${API_URL}/items/:id/restore`, ({ params }) => {
      restored.push(params['id']);
      return HttpResponse.json({ ...kurta, deletedAt: null });
    }),
  );
  renderWardrobe('/deleted');
  expect(await screen.findByText('6 days left')).toBeInTheDocument();
  expect(screen.getByText('Photo without details')).toBeInTheDocument();
  expect(screen.getByText('2 days left')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Restore Navy cotton kurta' }));
  expect(await screen.findByText('Back in your wardrobe')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText('Navy cotton kurta')).not.toBeInTheDocument());
  expect(restored).toEqual([kurta.id]);
});

it('keeps the item in the list when restoring is refused', async () => {
  const kurta = { ...readyItem(), deletedAt: deletedDaysAgo(0) };
  server.use(
    http.get(DELETED, () => HttpResponse.json({ data: [kurta] })),
    http.post(`${API_URL}/items/:id/restore`, () =>
      HttpResponse.json(problem(409, 'Your wardrobe is full.'), { status: 409 }),
    ),
  );
  renderWardrobe('/deleted');
  await userEvent.click(await screen.findByRole('button', { name: /^Restore/ }));
  expect(await screen.findByText('Your wardrobe is full.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Restore/ })).toBeEnabled();
});

it('has an empty state', async () => {
  server.use(http.get(DELETED, () => HttpResponse.json({ data: [] })));
  renderWardrobe('/deleted');
  expect(screen.getByRole('status', { name: 'Loading deleted items' })).toBeInTheDocument();
  expect(await screen.findByText(/^Nothing here/)).toBeInTheDocument();
});

it('explains a failure and recovers', async () => {
  server.use(
    http.get(DELETED, () => HttpResponse.json(problem(401, 'Sign in again.'), { status: 401 }), {
      once: true,
    }),
    http.get(DELETED, () => HttpResponse.json({ data: [] })),
  );
  renderWardrobe('/deleted');
  expect(await screen.findByRole('alert')).toHaveTextContent('Sign in again.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/^Nothing here/)).toBeInTheDocument();
});
