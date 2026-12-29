import { dateInIndia, type Item, type Recommendation, type WearLog } from '@wearcircle/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { API_URL, problem } from './helpers/fixtures';
import { readyItem } from './helpers/items';
import { outfit, recommendation } from './helpers/recommendations';
import { renderRecommend } from './helpers/render-recommend';
import { server } from './helpers/server';

const ID = 'b'.repeat(24);
const LOG_ID = 'c'.repeat(24);
const today = dateInIndia(new Date());

let current: Recommendation;
let wornOn: string;
let options: Item[];
/** Everything that was sent to change something. */
let sent: { method: string; path: string; body?: unknown }[];

const refuse = (detail: string, status = 400) =>
  HttpResponse.json(problem(status, detail), { status });
const change = (index: number, changes: Partial<Recommendation['outfits'][number]>) => {
  const outfits = current.outfits.map((old, at) => (at === index ? { ...old, ...changes } : old));
  current = { ...current, outfits };
};

beforeEach(() => {
  current = recommendation();
  wornOn = today;
  options = [
    readyItem({ name: 'Linen shirt' }),
    readyItem({ name: 'Navy polo', category: 'polo' }),
  ];
  sent = [];
  const base = `${API_URL}/recommendations/${ID}`;
  server.use(
    http.get(base, () => HttpResponse.json(current)),
    http.post(`${base}/feedback`, async ({ request }) => {
      const body = (await request.json()) as { rating: { index: number; value: 1 | -1 | null } };
      sent.push({ method: 'POST', path: 'feedback', body });
      change(body.rating.index, { rating: body.rating.value });
      return HttpResponse.json(current);
    }),
    http.post(`${base}/outfits/:index/swap`, async ({ request, params }) => {
      sent.push({
        method: 'POST',
        path: `swap ${String(params['index'])}`,
        body: await request.json(),
      });
      return HttpResponse.json({ data: options });
    }),
    http.patch(`${base}/outfits/:index`, async ({ request, params }) => {
      const body = (await request.json()) as { replace: string; with: string };
      sent.push({ method: 'PATCH', path: `outfit ${String(params['index'])}`, body });
      const items = (current.outfits[Number(params['index'])]?.items ?? []).map(
        (item) => (item.id === body.replace && options.find(({ id }) => id === body.with)) || item,
      );
      change(Number(params['index']), { items, title: 'Quiet classic', reason: 'New words.' });
      return HttpResponse.json(current);
    }),
    http.post(`${API_URL}/wearlogs`, async ({ request }) => {
      const body = (await request.json()) as { outfitIndex: number };
      sent.push({ method: 'POST', path: 'wearlogs', body });
      const log: WearLog = {
        id: LOG_ID,
        wornOn,
        occasionType: 'reception',
        items: current.outfits[body.outfitIndex]?.items ?? [],
        isComplete: true,
        recommendationId: ID,
      };
      return HttpResponse.json(log, { status: 201 });
    }),
    http.delete(`${API_URL}/wearlogs/:id`, ({ params }) => {
      sent.push({ method: 'DELETE', path: String(params['id']) });
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

async function openCard(index = 0) {
  renderRecommend(`/${ID}`);
  const card = (await screen.findAllByRole('article'))[index];
  if (!card) throw new Error(`there is no outfit ${index}`);
  const button = (name: string) => within(card).getByRole('button', { name });
  return { card, button, press: (name: string) => userEvent.click(button(name)) };
}

describe('thumbs', () => {
  it('can go up, down and back', async () => {
    const { button, press } = await openCard(1);
    const [up, down] = [button('I like this outfit'), button('I don’t like this outfit')];
    await press('I like this outfit');
    expect(up).toHaveAttribute('aria-pressed', 'true');
    await press('I don’t like this outfit');
    expect(up).toHaveAttribute('aria-pressed', 'false');
    expect(down).toHaveAttribute('aria-pressed', 'true');
    await press('I don’t like this outfit');
    expect(down).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(sent).toHaveLength(3));
    expect(sent.map(({ body }) => body)).toEqual([
      { rating: { index: 1, value: 1 } },
      { rating: { index: 1, value: -1 } },
      { rating: { index: 1, value: null } },
    ]);
  });

  it('go back to what they were when saving fails', async () => {
    change(0, { rating: 1 });
    server.use(
      http.post(`${API_URL}/recommendations/${ID}/feedback`, () => refuse('Could not save.')),
    );
    const { button, press } = await openCard();
    await press('I don’t like this outfit');
    expect(await screen.findByText('Could not save.')).toBeInTheDocument();
    expect(button('I like this outfit')).toHaveAttribute('aria-pressed', 'true');
    expect(button('I don’t like this outfit')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('I’ll wear this', () => {
  it('saves the day, and can be undone', async () => {
    const { card, button, press } = await openCard();
    button('I’ll wear this').focus();
    await userEvent.keyboard('{Enter}');
    expect(await within(card).findByText('You’re wearing this today')).toBeInTheDocument();
    expect(screen.getByText(/We won’t suggest it again too soon/)).toBeInTheDocument();
    expect(sent).toEqual([
      { method: 'POST', path: 'wearlogs', body: { recommendationId: ID, outfitIndex: 0 } },
    ]);
    // The button is gone, so the keyboard is at what took its place
    expect(button('Undo')).toHaveFocus();
    expect(within(card).queryByRole('button', { name: 'Swap a piece' })).not.toBeInTheDocument();

    await press('Undo');
    await waitFor(() => expect(button('I’ll wear this')).toBeInTheDocument());
    expect(sent.at(-1)).toEqual({ method: 'DELETE', path: LOG_ID });
  });

  it('names a day that is still ahead', async () => {
    wornOn = '2099-02-14';
    const { card, press } = await openCard();
    await press('I’ll wear this');
    expect(await within(card).findByText('You’re wearing this 14 Feb 2099')).toBeInTheDocument();
  });

  it('offers to wear it again when that was some time ago', async () => {
    change(0, { worn: { id: LOG_ID, wornOn: '2025-03-01' } });
    const { card, button } = await openCard();
    expect(button('Wear it again')).toBeEnabled();
    expect(within(card).getByText('Worn 1 Mar 2025')).toBeInTheDocument();
    expect(button('Swap a piece')).toBeInTheDocument();
  });

  it('counts as undone when the entry is already gone', async () => {
    change(0, { worn: { id: LOG_ID, wornOn: today } });
    server.use(http.delete(`${API_URL}/wearlogs/:id`, () => refuse('Not found.', 404)));
    const { button, press } = await openCard();
    await press('Undo');
    await waitFor(() => expect(button('I’ll wear this')).toBeInTheDocument());
    expect(screen.queryByText('Not found.')).not.toBeInTheDocument();
  });

  it('is not offered when a piece is gone', async () => {
    current = recommendation({ outfits: [outfit({ isComplete: false })] });
    const { card, button } = await openCard();
    expect(within(card).queryByRole('button', { name: /wear/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Swap a piece' })).not.toBeInTheDocument();
    expect(button('I like this outfit')).toBeInTheDocument();
  });
});

describe('swapping a piece', () => {
  it('shows others for the chosen piece and puts one in its place', async () => {
    const { card, button, press } = await openCard(2);
    const [shirt, trousers] = current.outfits[2]?.items ?? [];
    await press('Swap a piece');
    const panel = await screen.findByRole('dialog', { name: 'Swap a piece' });
    expect(await within(panel).findByRole('button', { name: 'Linen shirt' })).toBeInTheDocument();
    expect(within(panel).getByRole('radio', { name: 'White shirt' })).toBeChecked();

    options = [readyItem({ name: 'Grey chinos', slot: 'bottom', category: 'chinos' })];
    await userEvent.click(within(panel).getByRole('radio', { name: 'Black trousers' }));
    await userEvent.click(await within(panel).findByRole('button', { name: 'Grey chinos' }));
    await waitFor(() => expect(panel).not.toBeInTheDocument());
    expect(within(card).getByRole('heading')).toHaveTextContent('Quiet classic');
    expect(within(card).getByRole('link', { name: 'Grey chinos' })).toBeInTheDocument();
    expect(button('Swap a piece')).toHaveFocus();
    expect(sent.slice(0, 3)).toEqual([
      { method: 'POST', path: 'swap 2', body: { replace: shirt?.id } },
      { method: 'POST', path: 'swap 2', body: { replace: trousers?.id } },
      {
        method: 'PATCH',
        path: 'outfit 2',
        body: { replace: trousers?.id, with: options[0]?.id },
      },
    ]);
  });

  it('says so when there is nothing else', async () => {
    options = [];
    const { press } = await openCard();
    await press('Swap a piece');
    expect(
      await screen.findByText('You have no other tops that go with the rest.'),
    ).toBeInTheDocument();
  });

  it('stays open with a message when the swap fails', async () => {
    server.use(
      http.patch(`${API_URL}/recommendations/${ID}/outfits/:index`, () =>
        refuse('This outfit was changed.', 409),
      ),
    );
    const { card, press } = await openCard();
    await press('Swap a piece');
    await userEvent.click(await screen.findByRole('button', { name: 'Linen shirt' }));
    expect(await screen.findByText('This outfit was changed.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(within(card).getByRole('heading')).toHaveTextContent('Classic festive');
  });

  it('offers another try when the others cannot be loaded', async () => {
    const path = `${API_URL}/recommendations/${ID}/outfits/:index/swap`;
    server.use(http.post(path, () => refuse('Not now.'), { once: true }));
    const { press } = await openCard();
    await press('Swap a piece');
    expect(await screen.findByText('Not now.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Linen shirt' })).toBeInTheDocument();
  });
});

it('shows past ratings in the points once there are some', async () => {
  const [first] = current.outfits;
  if (!first) throw new Error('there is an outfit');
  change(1, { scoreBreakdown: { ...first.scoreBreakdown, feedback: 5 } });
  renderRecommend(`/${ID}`);
  const [without, withRating] = await screen.findAllByRole('article');
  if (!without || !withRating) throw new Error('there are two outfits');
  expect(within(without).queryByText('Your past ratings')).not.toBeInTheDocument();
  expect(within(without).getByText('Not worn lately')).toBeInTheDocument();
  expect(within(withRating).getByText('Your past ratings')).toBeInTheDocument();
});
