import type { ItemSummary, Slot } from '@wearcircle/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WaitingSteps } from '../src/features/recommend/components/WaitingSteps';
import { API_URL, me, problem } from './helpers/fixtures';
import { recommendation } from './helpers/recommendations';
import { renderRecommend } from './helpers/render-recommend';
import { server } from './helpers/server';

const RECOMMENDATIONS = `${API_URL}/recommendations`;
const summaryOf = (counts: Partial<Record<Slot, number>>): ItemSummary => {
  const slots = { top: 0, bottom: 0, one_piece: 0, outerwear: 0, footwear: 0, accessory: 0 };
  Object.assign(slots, counts);
  return { total: Object.values(slots).reduce((sum, count) => sum + count, 0), slots };
};

let summary: ItemSummary;
/** Every question that reached the API, with the key that makes it safe to repeat. */
let asked: { body: unknown; key: string | null }[];
let answer: () => Response | Promise<Response>;

beforeEach(() => {
  summary = summaryOf({ top: 4, bottom: 3, footwear: 2 });
  asked = [];
  answer = () => HttpResponse.json(recommendation(), { status: 201 });
  server.use(
    http.get(`${API_URL}/me`, () =>
      HttpResponse.json({ ...me, profile: { ...me.profile, city: 'Shillong' } }),
    ),
    http.get(`${API_URL}/items/summary`, () => HttpResponse.json(summary)),
    http.post(RECOMMENDATIONS, async ({ request }) => {
      asked.push({ body: await request.json(), key: request.headers.get('idempotency-key') });
      return answer();
    }),
  );
});

const question = () => screen.findByRole('textbox', { name: 'Where are you going?' });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
async function ask(text = 'dost ki shaadi') {
  await userEvent.type(await question(), text);
  await press('Get outfits');
}

describe('before asking', () => {
  it('says what is missing when the wardrobe cannot make an outfit', async () => {
    summary = summaryOf({ top: 2 });
    renderRecommend();
    expect(await screen.findByText(/Add a bottom and a pair of shoes first/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your wardrobe' })).toHaveAttribute(
      'href',
      '/app/wardrobe',
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('offers another try when the wardrobe cannot be loaded', async () => {
    const refuse = () => HttpResponse.json(problem(400, 'Taking a break.'), { status: 400 });
    server.use(http.get(`${API_URL}/items/summary`, refuse, { once: true }));
    renderRecommend();
    expect(await screen.findByText('Taking a break.')).toBeInTheDocument();
    await press('Try again');
    expect(await question()).toBeInTheDocument();
  });

  it('puts an example into the question, ready to be changed', async () => {
    renderRecommend();
    await question();
    await press('College fest');
    expect(await question()).toHaveValue('College fest');
    expect(await question()).toHaveFocus();
    expect(asked).toEqual([]);
  });

  it('asks for a few words when there are none', async () => {
    renderRecommend();
    await ask('  a ');
    expect(await screen.findByText(/Write a few words/)).toBeInTheDocument();
    expect(await question()).toBeInvalid();
    expect(await question()).toHaveAccessibleDescription(/Write a few words/);
    expect(asked).toEqual([]);
  });
});

describe('asking', () => {
  it('sends only the sentence, and opens the answer at its own address', async () => {
    const { path } = renderRecommend();
    await ask();
    expect(await screen.findByRole('heading', { level: 1, name: 'Reception' })).toHaveFocus();
    expect(path()).toBe(`/app/recommend/${'b'.repeat(24)}`);
    // The city of the profile was never on screen, so it is not sent either
    expect(asked).toEqual([
      { body: { text: 'dost ki shaadi' }, key: expect.stringMatching(/^[\w-]{36}$/) as string },
    ]);
  });

  it('sends the details once they are open, starting with the city of the profile', async () => {
    renderRecommend();
    await question();
    await press('More details');
    expect(screen.getByLabelText('City')).toHaveValue('Shillong');
    await userEvent.type(screen.getByLabelText('Date'), '2027-02-14');
    await userEvent.click(screen.getByRole('radio', { name: 'Evening' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Outdoors' }));
    await ask();
    await screen.findByRole('heading', { name: 'Reception' });
    expect(asked[0]?.body).toEqual({
      text: 'dost ki shaadi',
      date: '2027-02-14',
      timeOfDay: 'evening',
      setting: 'outdoor',
      city: 'Shillong',
    });
  });

  it('says what it is doing, with the real number of items', async () => {
    answer = () => delay('infinite').then(() => HttpResponse.json(null));
    renderRecommend();
    await ask();
    expect(await screen.findByRole('heading', { name: 'Finding your outfits' })).toHaveFocus();
    expect(screen.getByText('Picking from your 9 items')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('does not pull people back who went somewhere else meanwhile', async () => {
    let finish = () => {};
    answer = () =>
      new Promise((resolve) => {
        finish = () => resolve(HttpResponse.json(recommendation(), { status: 201 }));
      });
    const { path } = renderRecommend();
    await ask();
    await waitFor(() => expect(asked).toHaveLength(1));
    await userEvent.click(screen.getByRole('link', { name: 'Another page' }));
    finish();
    await act(() => delay(50));
    expect(path()).toBe('/other');
  });
});

describe('when it does not work', () => {
  it('keeps what was typed, and continues the same try after a lost connection', async () => {
    answer = () => HttpResponse.error();
    renderRecommend();
    await ask();
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your connection');
    expect(await question()).toHaveValue('dost ki shaadi');

    answer = () => HttpResponse.json(recommendation(), { status: 201 });
    await press('Try again');
    await screen.findByRole('heading', { name: 'Reception' });
    expect(asked).toHaveLength(2);
    expect(asked[1]).toEqual(asked[0]);
  });

  it('counts a changed question as a new one', async () => {
    answer = () => HttpResponse.error();
    renderRecommend();
    await ask();
    await screen.findByRole('alert');
    await userEvent.type(await question(), ' hai');
    await press('Try again');
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1]?.key).not.toBe(asked[0]?.key);
  });

  it('waits for the first try when the API is still working on it', async () => {
    const busy = {
      ...problem(409, 'This request is already being processed.'),
      type: 'urn:wearcircle:problem:request-in-progress',
    };
    answer = () => {
      answer = () => HttpResponse.json(recommendation(), { status: 201 });
      return HttpResponse.json(busy, { status: 409 });
    };
    renderRecommend();
    await ask();
    expect(await screen.findByRole('heading', { name: 'Reception' })).toBeInTheDocument();
    expect(asked).toHaveLength(2);
    expect(asked[1]?.key).toBe(asked[0]?.key);
  });

  it('explains the daily limit and does not suggest to try again', async () => {
    const detail = 'You have used all 20 outfit ideas for today. This resets at midnight.';
    answer = () => HttpResponse.json(problem(429, detail), { status: 429 });
    renderRecommend();
    await ask();
    expect(await screen.findByRole('alert')).toHaveTextContent(detail);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it('notices that the wardrobe has become too small', async () => {
    renderRecommend();
    await question();
    summary = summaryOf({ top: 1, bottom: 1 });
    answer = () => HttpResponse.json(problem(422, 'Add a pair of shoes first.'), { status: 422 });
    await ask();
    expect(await screen.findByText(/Add a pair of shoes first\. Then/)).toBeInTheDocument();
  });
});

describe('WaitingSteps', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const current = () =>
    screen.getAllByRole('listitem').find((step) => step.getAttribute('aria-current') === 'step');
  const wait = (ms: number) => {
    act(() => void vi.advanceTimersByTime(ms));
  };

  it('moves on with the time each step usually takes, and stays at the last one', () => {
    render(<WaitingSteps itemCount={undefined} />);
    expect(current()).toHaveTextContent('Understanding your occasion');
    wait(1600);
    expect(current()).toHaveTextContent('Picking from your wardrobe');
    expect(screen.getByRole('status')).toHaveTextContent('Picking from your wardrobe');
    wait(1100);
    expect(current()).toHaveTextContent('Styling your outfits');
    expect(screen.queryByText(/longer than usual/)).not.toBeInTheDocument();
    wait(10_000);
    expect(current()).toHaveTextContent('Styling your outfits');
    expect(screen.getByText(/longer than usual/)).toBeInTheDocument();
  });
});
