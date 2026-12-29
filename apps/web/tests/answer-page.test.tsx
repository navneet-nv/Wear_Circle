import type { ParsedOccasion, Recommendation } from '@wearcircle/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { clothFor, occasionFacts, occasionTitle } from '../src/features/recommend/occasion-view';
import { scoreRows } from '../src/features/recommend/score-view';
import { API_URL, me, problem } from './helpers/fixtures';
import { readyItem } from './helpers/items';
import { outfit, recommendation } from './helpers/recommendations';
import { renderRecommend } from './helpers/render-recommend';
import { server } from './helpers/server';

const ID = 'b'.repeat(24);
let current: Recommendation;
beforeEach(() => {
  current = recommendation();
  const slots = { top: 1, bottom: 1, one_piece: 0, outerwear: 0, footwear: 1, accessory: 0 };
  server.use(
    http.get(`${API_URL}/me`, () => HttpResponse.json(me)),
    http.get(`${API_URL}/items/summary`, () => HttpResponse.json({ total: 3, slots })),
    http.get(`${API_URL}/recommendations/:id`, ({ params }) =>
      params['id'] === ID
        ? HttpResponse.json(current)
        : HttpResponse.json(problem(404, 'Not found.'), { status: 404 }),
    ),
  );
});
const outfits = () => screen.findAllByRole('article');

describe('the answer', () => {
  it('shows what was understood and three outfits, best first', async () => {
    renderRecommend(`/${ID}`);
    const cards = await outfits();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Reception');
    expect(screen.getByText('“Cousin’s wedding reception”')).toBeInTheDocument();
    const facts = screen.getByRole('list', { name: 'What we understood' });
    expect(
      within(facts)
        .getAllByRole('listitem')
        .map((fact) => fact.textContent),
    ).toEqual(['Formal', 'Evening', 'Indoors', 'Winter']);
    const titles = cards.map((card) => within(card).getByRole('heading').textContent);
    expect(titles).toEqual(['Classic festive', 'Green and gold', 'Easy layers']);
    expect(screen.getByText(/dressy enough for a hall/)).toBeInTheDocument();
    // Opened from a link and not from the question, so the focus stays where it is
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus();
    expect(screen.queryByText(/not available/)).not.toBeInTheDocument();
  });

  it('shows every piece with its name, and leads to it', async () => {
    const pieces = [
      readyItem({ name: 'Green saree', slot: 'one_piece', category: 'saree' }),
      readyItem({ name: 'Gold heels', slot: 'footwear', category: 'heels' }),
      readyItem({ name: 'Pearl earrings', slot: 'accessory', category: 'jewellery' }),
    ];
    current = recommendation({ outfits: [outfit({ template: 'one_piece', items: pieces })] });
    renderRecommend(`/${ID}`);
    await outfits();
    for (const { id, attributes } of pieces) {
      const link = screen.getByRole('link', { name: attributes?.name ?? '' });
      expect(link).toHaveAttribute('href', `/app/wardrobe/${id}`);
    }
  });

  it('explains the points in words', async () => {
    renderRecommend(`/${ID}`);
    const [card] = await outfits();
    if (!card) throw new Error('there is an outfit');
    await userEvent.click(within(card).getByText('Why this works'));
    const values = within(card)
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(Object.fromEntries(values)).toEqual({
      'Dress code': 'Great',
      Colours: 'Good',
      'Made for the occasion': 'Fair',
      'Fits what you described': 'Weak',
      'Right for the season': 'Great',
      'Not worn lately': 'Great',
    });
  });

  it('says what is missing and where to add it', async () => {
    const missingAdvice = 'Only one outfit in your wardrobe really fits this.';
    current = recommendation({ outfits: [outfit()], missingAdvice });
    renderRecommend(`/${ID}`);
    expect(await screen.findByText(missingAdvice)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add clothes' })).toHaveAttribute(
      'href',
      '/app/wardrobe',
    );
  });

  it('is honest when nothing is right', async () => {
    current = recommendation({
      outfits: [],
      missingAdvice: 'Adding festive shoes would help most.',
      engine: { mode: 'fallback' },
    });
    renderRecommend(`/${ID}`);
    expect(await screen.findByText('Nothing you own is right for this yet')).toBeInTheDocument();
    expect(screen.getByText('Adding festive shoes would help most.')).toBeInTheDocument();
    // There was nothing for the AI to choose from
    expect(screen.queryByText(/AI stylist/)).not.toBeInTheDocument();
  });

  it('says so when the AI did not choose, and when a piece is gone', async () => {
    const [shirt] = outfit().items;
    current = recommendation({
      outfits: [outfit({ items: shirt ? [shirt] : [], isComplete: false }), outfit({ items: [] })],
      engine: { mode: 'fallback' },
    });
    renderRecommend(`/${ID}`);
    expect(await screen.findByText(/AI stylist was not available/)).toBeInTheDocument();
    expect(screen.getByText(/no longer in your wardrobe/)).toBeInTheDocument();
  });

  it('opens the question again with everything that was asked', async () => {
    current = recommendation({
      input: { text: 'Diwali at home', timeOfDay: 'night', date: '2027-10-29' },
    });
    renderRecommend(`/${ID}`);
    await userEvent.click(await screen.findByRole('link', { name: 'Change or ask again' }));
    expect(await screen.findByRole('textbox', { name: 'Where are you going?' })).toHaveValue(
      'Diwali at home',
    );
    expect(screen.getByRole('radio', { name: 'Night' })).toBeChecked();
    expect(screen.getByLabelText('Date')).toHaveValue('2027-10-29');
    // The city was not part of the question
    expect(screen.getByLabelText('City')).toHaveValue('');
  });
});

describe('when there is no answer to show', () => {
  it('says so for an address that leads nowhere', async () => {
    renderRecommend('/abc');
    expect(await screen.findByText('These outfit ideas are not here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ask for new ones' })).toHaveAttribute(
      'href',
      '/app/recommend',
    );
  });

  it('offers another try when loading fails', async () => {
    const refuse = () => HttpResponse.json(problem(403, 'Not now.'), { status: 403 });
    server.use(http.get(`${API_URL}/recommendations/:id`, refuse, { once: true }));
    renderRecommend(`/${ID}`);
    expect(await screen.findByText('Not now.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await outfits()).toHaveLength(3);
  });
});

describe('how an occasion is shown', () => {
  const occasion = (changes: Partial<ParsedOccasion>): ParsedOccasion => ({
    ...recommendation().occasion,
    ...changes,
  });

  it.each([
    [{ occasionType: 'wedding', culturalContext: 'haldi' }, 'haldi', 'Haldi'],
    [
      { occasionType: 'wedding', culturalContext: 'Mehendi ceremony' },
      'mehndi',
      'Mehendi ceremony',
    ],
    [{ occasionType: 'wedding' }, 'reception', 'Wedding'],
    [{ occasionType: 'festival', culturalContext: 'Diwali' }, 'haldi', 'Diwali'],
    [{ occasionType: 'interview' }, 'interview', 'Interview'],
    // Quiet, and never festive
    [{ occasionType: 'funeral' }, 'interview', 'Funeral'],
    [{ occasionType: 'other' }, 'college', 'Your outfits'],
    [
      { occasionType: 'party', culturalContext: 'A long sentence about where this is from' },
      'reception',
      'Party',
    ],
  ] as const)('%j is on %s cloth and called %s', (changes, cloth, title) => {
    expect(clothFor(occasion(changes))).toBe(cloth);
    expect(occasionTitle(occasion(changes))).toBe(title);
  });

  it('leaves out what nobody said', () => {
    const vague = { setting: 'unknown', timeOfDay: 'unknown', season: 'all' } as const;
    const formalityTarget = { min: 2, max: 3 } as const;
    expect(occasionFacts(occasion({ ...vague, formalityTarget }))).toEqual(['Smart-casual']);
  });

  it('does not judge the season when any would do', () => {
    const rows = scoreRows(outfit(), { season: 'all' });
    expect(rows.map(({ label }) => label)).not.toContain('Right for the season');
    expect(rows).toHaveLength(5);
  });
});
