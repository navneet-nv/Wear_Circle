import type { Item } from '@wearcircle/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyPatch } from '../src/features/wardrobe/item-form';
import { API_URL, problem } from './helpers/fixtures';
import { readyItem } from './helpers/items';
import { renderWardrobe } from './helpers/render-wardrobe';
import { server } from './helpers/server';

const ITEMS = `${API_URL}/items`;
let item: Item;
let isDeleted: boolean;
/** Everything that was sent to change something. */
let sent: { method: string; path: string; body?: unknown }[];

beforeEach(() => {
  item = readyItem();
  isDeleted = false;
  sent = [];
  server.use(
    http.get(ITEMS, ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      const isListed = !isDeleted && (status ? item.status === status : item.status !== 'archived');
      return HttpResponse.json({ data: isListed ? [item] : [], nextCursor: null });
    }),
    http.get(`${ITEMS}/:id`, ({ params }) =>
      params['id'] === item.id && !isDeleted
        ? HttpResponse.json(item)
        : HttpResponse.json(problem(404, 'We could not find this item.'), { status: 404 }),
    ),
    http.patch(`${ITEMS}/:id`, async ({ request }) => {
      const body = (await request.json()) as Parameters<typeof applyPatch>[1];
      sent.push({ method: 'PATCH', path: '', body });
      item = applyPatch(item, body);
      return HttpResponse.json(item);
    }),
    http.post(`${ITEMS}/:id/reanalyse`, ({ request }) => {
      sent.push({ method: 'POST', path: `reanalyse${new URL(request.url).search}` });
      const answer = { ...item, status: 'processing' as const };
      item = { ...readyItem({ name: 'Blue kurta' }), id: item.id };
      return HttpResponse.json(answer, { status: 202 });
    }),
    http.delete(`${ITEMS}/:id`, () => {
      sent.push({ method: 'DELETE', path: '' });
      isDeleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${ITEMS}/:id/restore`, () => {
      isDeleted = false;
      return HttpResponse.json(item);
    }),
  );
});

async function openItem() {
  const view = renderWardrobe(`/${item.id}`);
  await screen.findByRole('heading', { level: 1, name: 'Navy cotton kurta' });
  return view;
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const retype = async (label: string, text: string) => {
  await userEvent.clear(screen.getByLabelText(label));
  await userEvent.type(screen.getByLabelText(label), text);
};
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const confirm = (name: string) =>
  userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name }));

describe('editing', () => {
  it('fills the form with what is known', async () => {
    await openItem();
    expect(screen.getByLabelText('Name')).toHaveValue('Navy cotton kurta');
    expect(screen.getByLabelText('Type')).toHaveDisplayValue('Kurta');
    expect(screen.getByLabelText('Fit')).toHaveDisplayValue('Not sure');
    expect(screen.getByLabelText('How dressy')).toHaveDisplayValue('Smart-casual');
    expect(screen.getByLabelText('All year')).toBeChecked();
    expect(screen.getByLabelText('Festival')).toBeChecked();
    expect(screen.getByLabelText('Wedding')).not.toBeChecked();
    expect(screen.getByLabelText('Name of colour 1')).toHaveValue('navy');
    expect(screen.getByText('Not worn yet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });

  it('saves only what changed, and says so', async () => {
    await openItem();
    await retype('Name', 'Diwali kurta');
    await userEvent.click(screen.getByLabelText('Wedding'));
    await press('Add a colour');
    await press('Add gold');
    // Nothing but "Save" may send the form
    expect(sent).toEqual([]);
    await press('Save');
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(sent).toEqual([
      {
        method: 'PATCH',
        path: '',
        body: {
          attributes: {
            name: 'Diwali kurta',
            colors: [
              { name: 'navy', hex: '#1f2a55', share: 0.87 },
              { name: 'gold', hex: '#cfa03a', share: 0.13 },
            ],
            occasions: ['wedding', 'festival'],
          },
        },
      },
    ]);
    expect(title()).toBe('Diwali kurta');
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });

  it('puts another colour first, and removes one', async () => {
    const [navy] = item.attributes?.colors ?? [];
    if (!item.attributes || !navy) throw new Error('the fixture has a colour');
    const gold = { name: 'gold', hex: '#cfa03a', share: 0.3 };
    item.attributes.colors = [{ ...navy, share: 0.7 }, gold];
    await openItem();
    await press('Make gold the main colour');
    expect(screen.getByLabelText('Name of colour 1')).toHaveValue('gold');
    await press('Remove navy');
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();
    expect(sent).toEqual([]);
    await press('Save');
    await screen.findByText('Saved');
    expect(sent[0]?.body).toEqual({ attributes: { colors: [{ ...gold, share: 1 }] } });
  });

  it('explains what is missing and sends nothing', async () => {
    await openItem();
    await userEvent.clear(screen.getByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Price in ₹'), 'cheap');
    await press('Save');
    expect(await screen.findByText('Please fill this in.')).toBeInTheDocument();
    expect(screen.getByText(/enter a number/)).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInvalid();
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Please fill this in.');
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('asks for the type again when the kind changes', async () => {
    await openItem();
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'Bottom');
    expect(screen.getByLabelText('Type')).toHaveDisplayValue('Choose a type');
    await press('Save');
    expect(await screen.findByText('Please choose one.')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await userEvent.selectOptions(screen.getByLabelText('Type'), 'Jeans');
    await press('Save');
    await screen.findByText('Saved');
    expect(sent[0]?.body).toEqual({ attributes: { slot: 'bottom', category: 'jeans' } });
  });

  it('discards edits, and the old type comes back with the old kind', async () => {
    await openItem();
    await retype('Name', 'Oops');
    await userEvent.selectOptions(screen.getByLabelText('Kind'), 'Footwear');
    await press('Discard');
    expect(screen.getByLabelText('Name')).toHaveValue('Navy cotton kurta');
    expect(screen.getByLabelText('Kind')).toHaveDisplayValue('Top');
    expect(screen.getByLabelText('Type')).toHaveDisplayValue('Kurta');
    expect(sent).toEqual([]);
  });

  it('shows the new name at once, takes it back if saving fails, and keeps what was typed', async () => {
    server.use(
      http.patch(`${ITEMS}/:id`, async () => {
        await delay(150);
        return HttpResponse.json(problem(503, 'Saving did not work.'), { status: 503 });
      }),
    );
    await openItem();
    await retype('Name', 'Diwali kurta');
    await press('Save');
    await waitFor(() => expect(title()).toBe('Diwali kurta'));
    expect(await screen.findByText('Saving did not work.')).toBeInTheDocument();
    expect(title()).toBe('Navy cotton kurta');
    expect(screen.getByLabelText('Name')).toHaveValue('Diwali kurta');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('asks before unsaved edits are lost', async () => {
    const { path } = await openItem();
    await retype('Name', 'Diwali kurta');
    await userEvent.click(screen.getByRole('link', { name: 'Another page' }));
    expect(screen.getByRole('alertdialog', { name: 'Leave without saving?' })).toBeInTheDocument();
    await confirm('Keep editing');
    expect(screen.getByLabelText('Name')).toHaveValue('Diwali kurta');

    await userEvent.click(screen.getByRole('link', { name: 'Another page' }));
    await confirm('Discard changes');
    expect(await screen.findByText('Somewhere else')).toBeInTheDocument();
    expect(path()).toBe('/other');
    expect(sent).toEqual([]);
  });
});

describe('actions', () => {
  it('analyses again without asking when the user has changed nothing', async () => {
    await openItem();
    await press('Analyse again');
    expect(await screen.findByRole('heading', { name: 'Analysing…' })).toBeInTheDocument();
    expect(sent).toEqual([{ method: 'POST', path: 'reanalyse' }]);
    await screen.findByRole('heading', { level: 1, name: 'Blue kurta' });
    expect(screen.getByLabelText('Name')).toHaveValue('Blue kurta');
  });

  it('asks before the AI replaces edits', async () => {
    item = { ...item, attributesSource: 'user_edited' };
    await openItem();
    await press('Analyse again');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Your purchase info stays');
    expect(sent).toEqual([]);
    await confirm('Analyse again');
    await screen.findByRole('heading', { name: 'Analysing…' });
    expect(sent).toEqual([{ method: 'POST', path: 'reanalyse?force=true' }]);
  });

  it('says when the last analysis did not work', async () => {
    item = { ...item, failureReason: 'ai_error' };
    await openItem();
    expect(screen.getByText(/these are the earlier details/)).toBeInTheDocument();
  });

  it('archives an item and takes it out again', async () => {
    await openItem();
    await press('Archive');
    expect(await screen.findByText('Moved to the archive')).toBeInTheDocument();
    expect(screen.getByText(/This item is in the archive/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Analyse again' })).not.toBeInTheDocument();
    await press('Take out of the archive');
    await waitFor(() => expect(screen.queryByText(/is in the archive/)).not.toBeInTheDocument());
    expect(sent.map(({ body }) => body)).toEqual([{ archived: true }, { archived: false }]);
  });

  it('deletes after a question, also with unsaved edits, and "Undo" brings it back', async () => {
    const { path } = await openItem();
    await retype('Name', 'Diwali kurta');
    await press('Delete');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('restore it for 7 days');
    await confirm('Cancel');
    expect(sent).toEqual([]);

    await press('Delete');
    await confirm('Delete');
    await waitFor(() => expect(path()).toBe('/app/wardrobe'));
    await waitFor(() => expect(screen.queryByText('Navy cotton kurta')).not.toBeInTheDocument());
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Navy cotton kurta')).toBeInTheDocument();
  });
});

describe('other states', () => {
  it('says so when there is no such item', async () => {
    renderWardrobe('/000000000000000000000fff');
    expect(screen.getByRole('status', { name: 'Loading the item' })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'This item is not in your wardrobe' }),
    ).toBeInTheDocument();
  });

  it('recovers from a failure with "Try again"', async () => {
    server.use(
      http.get(
        `${ITEMS}/:id`,
        () => HttpResponse.json(problem(401, 'Sign in again.'), { status: 401 }),
        { once: true },
      ),
    );
    renderWardrobe(`/${item.id}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in again.');
    await press('Try again');
    expect(await screen.findByLabelText('Name')).toBeInTheDocument();
  });
});
