import { render, screen } from '@testing-library/react';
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
    expect(screen.getByText(/navy blazer, white shirt/i)).toBeInTheDocument();
    expect(screen.queryByText(/pink cotton kurta, white churidar/i)).not.toBeInTheDocument();
  });

  it('can be paused, and says whether it is', async () => {
    const pause = await screen.findByRole('button', { name: 'Pause the moving background' });
    expect(pause).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(pause);
    expect(pause).toHaveAttribute('aria-pressed', 'true');
  });
});
