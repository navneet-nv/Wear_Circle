import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../src/app/router';

const clerkLoaded = vi.hoisted(() => vi.fn());
vi.mock('@clerk/react', () => {
  clerkLoaded();
  return {};
});

describe('landing page', () => {
  beforeEach(() => {
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  });

  it('works without WebGL, without keys and without loading the sign-in library', async () => {
    expect(
      await screen.findByRole('heading', { level: 1, name: /never wonder what to wear again/i }),
    ).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Start your wardrobe' });
    links.forEach((link) => expect(link).toHaveAttribute('href', '/sign-up'));
    expect(clerkLoaded).not.toHaveBeenCalled();
  });

  it('answers with an outfit for the chosen occasion', async () => {
    const interview = await screen.findByRole('radio', { name: 'Interview' });
    expect(screen.getByRole('radio', { name: 'Haldi' })).toBeChecked();

    await userEvent.click(interview);
    expect(interview).toBeChecked();
    expect(screen.getByText(/charcoal trousers, brown oxfords/i)).toBeInTheDocument();
    expect(screen.queryByText(/pink cotton kurta, white churidar/i)).not.toBeInTheDocument();
  });

  it('tells one story: a photo, an occasion, and outfits with reasons', async () => {
    expect(await screen.findByText(/cousin's wedding, evening, outdoor/i)).toBeInTheDocument();
    const outfits = within(screen.getByRole('list', { name: 'Example outfits' }));
    expect(outfits.getAllByRole('listitem')).toHaveLength(3);
    expect(outfits.getByText(/you have never worn this anarkali/i)).toBeInTheDocument();
  });

  it('brings the chosen clothes to the front of the rail and says how many there are', async () => {
    const rail = within(await screen.findByRole('region', { name: 'Example wardrobe' }));
    const names = () => rail.getAllByRole('listitem').map((item) => item.textContent);
    expect(names()).toHaveLength(12);

    await userEvent.click(screen.getByRole('radio', { name: 'Never worn' }));
    expect(names().slice(0, 3)).toEqual([
      'Green anarkaliNever worn',
      'Ivory silk kurtaNever worn',
      'Pink cotton kurtaWorn 3 times',
    ]);
    expect(names()).toHaveLength(12);
    expect(screen.getByText('Never worn: 2 of 12')).toBeInTheDocument();
  });

  it('answers the common questions', async () => {
    const question = await screen.findByText('Who can see my photos?');
    const answer = screen.getByText(/openai reads each one/i);
    expect(answer).not.toBeVisible();
    await userEvent.click(question);
    expect(answer).toBeVisible();
  });

  it('can be paused, and says whether it is', async () => {
    const pause = await screen.findByRole('button', { name: 'Pause the moving background' });
    expect(pause).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(pause);
    expect(pause).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('landing page without motion', () => {
  it('shows everything at once', async () => {
    const reduced = vi.spyOn(window, 'matchMedia').mockImplementation(
      (media) =>
        ({
          media,
          matches: media.includes('reduced-motion'),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading.closest('.landing')).toHaveAttribute('data-motion', 'off');
    reduced.mockRestore();
  });
});
