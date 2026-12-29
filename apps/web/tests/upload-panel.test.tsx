import type { Item } from '@wearcircle/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import type * as UploadModule from '../src/lib/upload';
import { UploadError } from '../src/lib/upload';
import { API_URL } from './helpers/fixtures';
import { newItem, readyItem } from './helpers/items';
import { renderWardrobe } from './helpers/render-wardrobe';
import { server } from './helpers/server';

const upload = vi.hoisted(() => vi.fn<typeof UploadModule.uploadPhoto>());
vi.mock('../src/lib/upload', async (load) => ({
  ...(await load<typeof UploadModule>()),
  uploadPhoto: upload,
}));

let finish: (() => void)[];
let wardrobe: Item[];

beforeEach(() => {
  finish = [];
  wardrobe = [readyItem()];
  Object.assign(URL, { createObjectURL: () => 'blob:photo', revokeObjectURL: () => undefined });
  upload.mockReset().mockImplementation((_file, { onStatus }) => {
    onStatus({ step: 'uploading', percent: 40 });
    return new Promise((resolve) => {
      finish.push(() => {
        const item = newItem();
        wardrobe = [item, ...wardrobe];
        onStatus({ step: 'analysing' });
        resolve(item);
      });
    });
  });
  server.use(
    http.get(`${API_URL}/items`, ({ request }) => {
      const status = new URL(request.url).searchParams.get('status');
      const data = wardrobe.filter((item) => !status || item.status === status);
      return HttpResponse.json({ data, nextCursor: null });
    }),
  );
});

const photos = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => new File(['x'], `${index + 1}.jpg`, { type: 'image/jpeg' }),
  );

async function openPanel(search = '') {
  const view = renderWardrobe(search);
  await screen.findByText('Navy cotton kurta');
  await userEvent.click(screen.getByRole('button', { name: 'Add clothes' }));
  const panel = screen.getByRole('dialog', { name: 'Add clothes' });
  return { ...view, panel };
}

const pick = (files: File[]) =>
  fireEvent.change(screen.getByLabelText('Choose photos', { selector: 'input' }), {
    target: { files },
  });
const finishAll = () => finish.splice(0).forEach((end) => end());

it('shows each photo with its progress and puts it in the wardrobe when it is in', async () => {
  const { panel } = await openPanel();
  pick(photos(2));
  const rows = within(panel).getAllByRole('listitem');
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent('Uploading, 40%');
  expect(within(panel).getByRole('progressbar', { name: 'Uploading 1.jpg' })).toHaveAttribute(
    'aria-valuenow',
    '40',
  );

  finishAll();
  expect(await within(panel).findByText('Added 2 of 2')).toBeInTheDocument();
  await userEvent.click(within(panel).getByRole('button', { name: 'Done' }));
  expect(await screen.findAllByText('Analysing…')).toHaveLength(2);
  // Everything was on screen a moment ago, so no message repeats it
  expect(screen.queryByText(/added to your wardrobe/)).not.toBeInTheDocument();
});

it('takes ten photos at a time and says how many are left out', async () => {
  const { panel } = await openPanel();
  pick(photos(12));
  expect(within(panel).getAllByRole('listitem')).toHaveLength(10);
  expect(within(panel).getByRole('alert')).toHaveTextContent('2 more were left out');
});

it('cancels a photo, and tries a failed one again', async () => {
  upload.mockRejectedValueOnce(new UploadError('The connection dropped.', true));
  const { panel } = await openPanel();
  pick(photos(2));
  expect(await within(panel).findByText('The connection dropped.')).toBeInTheDocument();
  // Read out too: the row itself is easy to miss, and silent
  expect(within(panel).getByRole('status')).toHaveTextContent('Added 0 of 2, 1 not added');
  await userEvent.click(within(panel).getByRole('button', { name: 'Cancel 2.jpg' }));
  expect(within(panel).getAllByRole('listitem')).toHaveLength(1);

  await userEvent.click(within(panel).getByRole('button', { name: 'Try 1.jpg again' }));
  expect(upload).toHaveBeenCalledTimes(3);
  expect(within(panel).getByText('Uploading, 40%')).toBeInTheDocument();
});

it('keeps uploading on other pages, warns before the tab closes, and reports the end', async () => {
  const { panel } = await openPanel();
  pick(photos(2));
  await userEvent.click(within(panel).getByRole('button', { name: 'Continue in the background' }));
  await userEvent.click(screen.getByRole('link', { name: 'Another page' }));
  expect(await screen.findByText('Somewhere else')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Added 0 of 2' })).toBeInTheDocument();
  const closing = () => fireEvent(window, new Event('beforeunload', { cancelable: true }));
  expect(closing()).toBe(false);

  finishAll();
  expect(await screen.findByText('2 photos added to your wardrobe')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('button', { name: /of 2/ })).toBeNull());
  expect(closing()).toBe(true);
});

it('gives the keyboard back to the button that opened it', async () => {
  await openPanel();
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Add clothes' })).toHaveFocus());
});

it('shows new photos even if a filter was on', async () => {
  const { search } = await openPanel('?slot=top');
  expect(search()).toBe('');
});
