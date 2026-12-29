import { QueryClient, QueryObserver, type InfiniteData } from '@tanstack/react-query';
import type { ItemPage } from '@wearcircle/shared';
import { expect, it } from 'vitest';
import { itemKeys } from '../src/features/wardrobe/api';
import { addItem } from '../src/features/wardrobe/item-cache';
import { newItem, readyItem } from './helpers/items';

type ItemPages = InfiniteData<ItemPage, string | null>;
const pages = (data: ItemPage['data']): ItemPages => ({
  pages: [{ data, nextCursor: null }],
  pageParams: [null],
});

it('puts a new item first, once', () => {
  const client = new QueryClient();
  const old = readyItem();
  const added = newItem();
  client.setQueryData(itemKeys.list({}), pages([old]));
  addItem(client, added);
  addItem(client, added);
  expect(client.getQueryData(itemKeys.list({}))).toEqual(pages([added, old]));
});

it('does not let an answer that was already on its way hide the new item', async () => {
  const client = new QueryClient();
  const old = readyItem();
  const added = newItem();
  const answers = [Promise.withResolvers<ItemPages>(), Promise.withResolvers<ItemPages>()];
  let requests = 0;
  // Like the page: something is on screen that waits for the list
  const observer = new QueryObserver(client, {
    queryKey: itemKeys.list({}),
    queryFn: () => {
      const answer = answers[requests];
      requests += 1;
      if (!answer) throw new Error('one request too many');
      return answer.promise;
    },
  });
  const leave = observer.subscribe(() => undefined);
  addItem(client, added);
  // The first answer was made before the item existed
  answers[0]?.resolve(pages([old]));
  answers[1]?.resolve(pages([added, old]));
  await expect.poll(() => client.getQueryData(itemKeys.list({}))).toEqual(pages([added, old]));
  leave();
});
