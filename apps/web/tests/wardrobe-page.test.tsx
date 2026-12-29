import type { Item } from '@wearcircle/shared';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useWardrobeFilters } from '../src/features/wardrobe/hooks/use-wardrobe-filters';
import { API_URL, problem } from './helpers/fixtures';
import { failedItem, newItem, readyItem } from './helpers/items';
import { renderWardrobe } from './helpers/render-wardrobe';
import { server } from './helpers/server';

const ITEMS = `${API_URL}/items`;
const sneakers = { name: 'White sneakers', slot: 'footwear', category: 'sneakers' } as const;
let wardrobe: Item[];
/** The queries of every request for the list, without the ones that only check on the analysis. */
let queries: string[];

beforeEach(() => {
  wardrobe = [];
  queries = [];
  server.use(
    http.get(ITEMS, ({ request }) => {
      const { searchParams } = new URL(request.url);
      const status = searchParams.get('status');
      if (!status) queries.push(searchParams.toString());
      const slot = searchParams.get('slot');
      const data = wardrobe.filter(
        (item) => (!status || item.status === status) && (!slot || item.attributes?.slot === slot),
      );
      return HttpResponse.json({ data, nextCursor: null });
    }),
    http.get(`${ITEMS}/:id`, ({ params }) => {
      const item = wardrobe.find(({ id }) => id === params['id']);
      if (item) return HttpResponse.json(item);
      return HttpResponse.json(problem(404, 'We could not find this item.'), { status: 404 });
    }),
  );
});
afterEach(() => vi.useRealTimers());

const names = () =>
  within(screen.getByRole('tabpanel'))
    .getAllByRole('listitem')
    .map((card) => card.querySelector('p')?.textContent);

describe('the grid', () => {
  it('shows a loading state, then each item with its photo, name and kind', async () => {
    wardrobe = [readyItem(), readyItem(sneakers)];
    renderWardrobe();
    expect(screen.getByRole('status', { name: 'Loading your clothes' })).toBeInTheDocument();

    const card = (await screen.findByText('White sneakers')).closest('li');
    if (!card) throw new Error('the item is not in a list');
    expect(within(card).getByText('Footwear')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: /White sneakers/ })).toHaveAttribute(
      'src',
      wardrobe[1]?.thumbUrl,
    );
    expect(names()).toEqual(['Navy cotton kurta', 'White sneakers']);
    expect(screen.queryByRole('status', { name: /Loading/ })).not.toBeInTheDocument();
  });

  it('helps a new user to take the first photos', async () => {
    renderWardrobe();
    expect(await screen.findByRole('heading', { name: 'Add your first items' })).toBeVisible();
    expect(screen.getByText('Plain background')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add clothes' }));
    expect(screen.getByRole('dialog', { name: 'Add clothes' })).toBeInTheDocument();
  });

  it('explains a failure and recovers with "Try again"', async () => {
    wardrobe = [readyItem()];
    server.use(
      http.get(ITEMS, () => HttpResponse.json(problem(401, 'Sign in again.'), { status: 401 }), {
        once: true,
      }),
      // The check on unfinished items runs at the same time and must not use up the failure
      http.get(ITEMS, () => HttpResponse.json(problem(401, 'Sign in again.'), { status: 401 }), {
        once: true,
      }),
    );
    renderWardrobe();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in again.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Navy cotton kurta')).toBeInTheDocument();
  });

  it('loads the next page, and waits for a tap after a failure', async () => {
    let failures = 1;
    server.use(
      http.get(ITEMS, ({ request }) => {
        const { searchParams } = new URL(request.url);
        if (searchParams.get('status')) return HttpResponse.json({ data: [], nextCursor: null });
        if (!searchParams.get('cursor')) {
          return HttpResponse.json({ data: [readyItem({ name: 'First' })], nextCursor: 'next' });
        }
        failures -= 1;
        if (failures >= 0) return HttpResponse.json(problem(400, 'Not now.'), { status: 400 });
        return HttpResponse.json({ data: [readyItem({ name: 'Second' })], nextCursor: null });
      }),
    );
    renderWardrobe();
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not now.');
    expect(names()).toEqual(['First']);

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Second');
    expect(names()).toEqual(['First', 'Second']);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });
});

describe('items without a result', () => {
  const nextPoll = () => act(() => vi.advanceTimersByTimeAsync(3000));

  it('fills in an analysed item without loading the wardrobe again, then stops asking', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fresh = newItem();
    wardrobe = [fresh, readyItem()];
    let requests = 0;
    server.events.on('request:start', () => (requests += 1));
    renderWardrobe();
    expect(await screen.findByText('Analysing…')).toBeInTheDocument();
    expect(await screen.findByText('Analysing 1 photo…')).toBeInTheDocument();

    wardrobe = [{ ...readyItem({ name: 'Red saree' }), id: fresh.id }, ...wardrobe.slice(1)];
    await nextPoll();
    expect(await screen.findByText('Red saree')).toBeInTheDocument();
    expect(screen.queryByText(/Analysing/)).not.toBeInTheDocument();
    expect(queries).toEqual(['']);

    await nextPoll();
    const settled = requests;
    await nextPoll();
    await nextPoll();
    expect(requests).toBe(settled);
    server.events.removeAllListeners();
  });

  it('removes an item that was deleted somewhere else', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    wardrobe = [newItem(), readyItem()];
    renderWardrobe();
    await screen.findByText('Analysing…');
    wardrobe = wardrobe.slice(1);
    await nextPoll();
    await waitFor(() => expect(names()).toEqual(['Navy cotton kurta']));
  });

  it('says why a photo failed, and tries again', async () => {
    const failed = failedItem();
    wardrobe = [failed];
    server.use(
      http.post(`${ITEMS}/${failed.id}/reanalyse`, () => {
        wardrobe = [{ ...failed, status: 'processing', failureReason: null }];
        return HttpResponse.json(wardrobe[0], { status: 202 });
      }),
    );
    renderWardrobe();
    expect(await screen.findByText(/doesn’t look like clothing/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Analysing…')).toBeInTheDocument();
  });

  it('deletes a failed item, and "Undo" brings it back', async () => {
    const failed = failedItem();
    wardrobe = [failed, readyItem()];
    server.use(
      http.delete(`${ITEMS}/${failed.id}`, () => {
        wardrobe = wardrobe.slice(1);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${ITEMS}/${failed.id}/restore`, () => {
        wardrobe = [failed, ...wardrobe];
        return HttpResponse.json(failed);
      }),
    );
    renderWardrobe();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(names()).toEqual(['Navy cotton kurta']));
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText(/doesn’t look like clothing/)).toBeInTheDocument();
  });

  it('keeps the item and says so when deleting does not work', async () => {
    const failed = failedItem();
    wardrobe = [failed];
    server.use(
      http.delete(`${ITEMS}/${failed.id}`, () =>
        HttpResponse.json(problem(500, 'That did not work.'), { status: 500 }),
      ),
    );
    renderWardrobe();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('That did not work.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
  });
});

describe('filters', () => {
  it('puts every choice in the address and asks the API for it', async () => {
    wardrobe = [readyItem()];
    const { search } = renderWardrobe();
    await screen.findByText('Navy cotton kurta');

    await userEvent.click(screen.getByRole('tab', { name: 'Tops' }));
    expect(search()).toBe('?slot=top');
    await userEvent.click(screen.getByRole('button', { name: 'navy' }));
    expect(screen.getByRole('button', { name: 'navy' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.selectOptions(screen.getByLabelText('Occasion'), 'Family gathering');
    expect(search()).toBe('?slot=top&color=navy&occasion=family_gathering');
    await waitFor(() =>
      expect(queries.at(-1)).toBe('slot=top&color=navy&occasion=family_gathering'),
    );

    // Tapping the chosen colour again turns it off
    await userEvent.click(screen.getByRole('button', { name: 'navy' }));
    await userEvent.click(screen.getByRole('tab', { name: 'All' }));
    expect(search()).toBe('?occasion=family_gathering');
  });

  it('keeps both of two quick choices', () => {
    const { result } = renderHook(useWardrobeFilters, { wrapper: MemoryRouter });
    // On a slow phone the second tap can come before the page has shown the first
    act(() => {
      result.current.setFilters({ slot: 'top' });
      result.current.setFilters({ color: 'black' });
    });
    expect(result.current.filters).toEqual({ slot: 'top', color: 'black' });
    act(() => {
      result.current.clearFilters();
      result.current.setFilters({ q: 'kurta' });
    });
    expect(result.current.filters).toEqual({ q: 'kurta' });
  });

  it('searches once the typing stops, and "Clear filters" empties the field', async () => {
    wardrobe = [readyItem()];
    const { search } = renderWardrobe();
    await screen.findByText('Navy cotton kurta');
    const field = screen.getByRole('searchbox', { name: 'Search your wardrobe' });

    await userEvent.type(field, ' kurta ');
    await waitFor(() => expect(search()).toBe('?q=kurta'));
    await waitFor(() => expect(queries).toEqual(['', 'q=kurta']));
    // The answer must not take away what is in the field while someone is typing
    expect(field).toHaveValue(' kurta ');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(search()).toBe('');
    expect(field).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('starts from the address and ignores filters that make no sense', async () => {
    wardrobe = [readyItem(), readyItem(sneakers)];
    renderWardrobe('?slot=footwear&occasion=moon_landing&utm_source=x');
    expect(await screen.findByText('White sneakers')).toBeInTheDocument();
    expect(names()).toEqual(['White sneakers']);
    expect(screen.getByRole('tab', { name: 'Footwear' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Occasion')).toHaveDisplayValue('Any occasion');
    expect(queries).toEqual(['slot=footwear']);
  });

  it('does not mistake "nothing matches" for an empty wardrobe', async () => {
    wardrobe = [readyItem()];
    renderWardrobe('?slot=outerwear');
    expect(await screen.findByRole('heading', { name: 'Nothing matches' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Navy cotton kurta')).toBeInTheDocument();
    expect(screen.queryByText('Add your first items')).not.toBeInTheDocument();
  });
});

describe('other places', () => {
  it('opens an item, and "Wardrobe" goes back to the same filters', async () => {
    wardrobe = [readyItem(), readyItem(sneakers)];
    const { path, search } = renderWardrobe('?slot=footwear');
    await userEvent.click(await screen.findByRole('link', { name: 'White sneakers' }));
    expect(path()).toBe(`/app/wardrobe/${wardrobe[1]?.id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'White sneakers' })).toBeVisible();
    await userEvent.click(screen.getByRole('link', { name: 'Wardrobe' }));
    await waitFor(() => expect(path()).toBe('/app/wardrobe'));
    expect(search()).toBe('?slot=footwear');
  });

  it('keeps the archive apart, and clearing filters does not leave it', async () => {
    wardrobe = [{ ...readyItem({ name: 'Old school blazer' }), status: 'archived' }];
    const { search } = renderWardrobe();
    await userEvent.click(await screen.findByRole('button', { name: 'More' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Archive' })).toBeInTheDocument();
    expect(await screen.findByText('Old school blazer')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add clothes' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Footwear' }));
    expect(search()).toBe('?status=archived&slot=footwear');
    expect(await screen.findByRole('heading', { name: 'Nothing matches' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(search()).toBe('?status=archived');
  });

  it('says when the archive is empty', async () => {
    renderWardrobe('?status=archived');
    expect(await screen.findByRole('heading', { name: 'The archive is empty' })).toBeVisible();
  });
});
