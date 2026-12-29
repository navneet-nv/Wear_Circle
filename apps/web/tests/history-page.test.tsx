import { dateInIndia, type Recommendation, type WearLog } from '@wearcircle/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { API_URL, problem } from './helpers/fixtures';
import { readyItem } from './helpers/items';
import { outfit, recommendation } from './helpers/recommendations';
import { renderRecommend } from './helpers/render-recommend';
import { server } from './helpers/server';

const today = dateInIndia(new Date());
const id = (letter: string) => letter.repeat(24);
let asked: Recommendation[];
let worn: WearLog[];

const log = (changes: Partial<WearLog> = {}): WearLog => ({
  id: id('c'),
  wornOn: today,
  occasionType: 'party',
  items: [readyItem({ name: 'Pink kurta' })],
  isComplete: true,
  recommendationId: id('b'),
  ...changes,
});

beforeEach(() => {
  asked = [];
  worn = [];
  server.use(
    // Two entries a page, so that loading more can be tested
    http.get(`${API_URL}/recommendations`, ({ request }) => {
      const from = Number(new URL(request.url).searchParams.get('cursor') ?? 0);
      const nextCursor = asked.length > from + 2 ? String(from + 2) : null;
      return HttpResponse.json({ data: asked.slice(from, from + 2), nextCursor });
    }),
    http.get(`${API_URL}/wearlogs`, () => HttpResponse.json({ data: worn, nextCursor: null })),
    http.delete(`${API_URL}/wearlogs/:id`, ({ params }) => {
      worn = worn.filter((entry) => entry.id !== params['id']);
      return new HttpResponse(null, { status: 204 });
    }),
  );
});
const visit = (search = '') => renderRecommend(search, '/app/history');
const tab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));

describe('what was asked', () => {
  it('shows each question with the first outfit, and opens its answer', async () => {
    asked = [recommendation({ createdAt: new Date().toISOString() })];
    visit();
    const row = await screen.findByRole('listitem');
    expect(row).toHaveTextContent('“Cousin’s wedding reception”');
    expect(row).toHaveTextContent('Today');
    expect(
      within(row)
        .getAllByRole('img')
        .map((image) => image.getAttribute('alt')),
    ).toEqual(['White shirt', 'Black trousers', 'Brown loafers']);
    expect(within(row).getByRole('link', { name: 'Reception' })).toHaveAttribute(
      'href',
      `/app/recommend/${id('b')}`,
    );
  });

  it('shows the outfit that was worn instead, and when', async () => {
    const items = [readyItem({ name: 'Green anarkali' })];
    const chosen = outfit({ items, worn: { id: id('c'), wornOn: '2099-02-14' } });
    asked = [recommendation({ outfits: [outfit(), chosen] })];
    visit();
    expect(await screen.findByRole('img', { name: 'Green anarkali' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'White shirt' })).not.toBeInTheDocument();
    expect(screen.getByText('Planned for 14 Feb 2099')).toBeInTheDocument();
  });

  it('says so when nothing was right', async () => {
    asked = [recommendation({ outfits: [] })];
    visit();
    expect(await screen.findByText(/Nothing in your wardrobe was right/)).toBeInTheDocument();
  });

  it('loads more on request', async () => {
    asked = ['1', '2', '3'].map((digit) => recommendation({ id: id(digit) }));
    visit();
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3));
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('explains itself while it is empty', async () => {
    visit();
    expect(await screen.findByText('Nothing asked yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get an outfit' })).toHaveAttribute(
      'href',
      '/app/recommend',
    );
  });

  it('offers another try when loading fails', async () => {
    const refuse = () => HttpResponse.json(problem(400, 'Not now.'), { status: 400 });
    server.use(http.get(`${API_URL}/recommendations`, refuse, { once: true }));
    visit();
    expect(await screen.findByText('Not now.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Nothing asked yet')).toBeInTheDocument();
  });
});

describe('what was worn', () => {
  it('is a tab of its own that survives a reload', async () => {
    worn = [
      log({ id: id('d'), wornOn: '2099-02-14', occasionType: 'family_gathering' }),
      log({ isComplete: false }),
    ];
    const { search } = visit();
    await screen.findByText('Nothing asked yet');
    await tab('Worn');
    expect(search()).toBe('?tab=worn');
    const [ahead, now] = await screen.findAllByRole('listitem');
    expect(ahead).toHaveTextContent('14 Feb 2099Planned · Family gathering');
    expect(now).toHaveTextContent('TodayParty');
    expect(now).toHaveTextContent('Something you wore is no longer in your wardrobe.');
  });

  it('can be removed after a question, without losing the keyboard', async () => {
    worn = [log(), log({ id: id('d'), wornOn: '2026-01-05' })];
    visit('?tab=worn');
    const button = await screen.findByRole('button', { name: 'Remove today from your history' });
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(worn).toHaveLength(2);
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
    expect(worn.map((entry) => entry.id)).toEqual([id('d')]);
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('explains itself while it is empty', async () => {
    visit('?tab=worn');
    expect(await screen.findByText('Nothing worn yet')).toBeInTheDocument();
  });
});
