import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import type { Item, ItemPage } from '@wearwise/shared';
import { itemKeys } from './api';

type ItemPages = InfiniteData<ItemPage, string | null>;

function changeLists(client: QueryClient, change: (items: Item[]) => Item[]): void {
  client.setQueriesData<ItemPages>(
    { queryKey: itemKeys.lists },
    (list) =>
      list && { ...list, pages: list.pages.map((page) => ({ ...page, data: change(page.data) })) },
  );
}

/** Every item that any list has loaded so far. The same item can be in more than one list. */
export function loadedItems(client: QueryClient): Item[] {
  return client
    .getQueriesData<ItemPages>({ queryKey: itemKeys.lists })
    .flatMap(([, list]) => list?.pages.flatMap((page) => page.data) ?? []);
}

export function replaceItem(client: QueryClient, item: Item): void {
  changeLists(client, (items) => items.map((current) => (current.id === item.id ? item : current)));
}

export function removeItem(client: QueryClient, id: string): void {
  changeLists(client, (items) => items.filter((item) => item.id !== id));
}

/** Puts a new item at the front of the wardrobe, without loading the wardrobe again. */
export function addItem(client: QueryClient, item: Item): void {
  client.setQueryData<ItemPages>(itemKeys.list({}), (list) => {
    const [first, ...rest] = list?.pages ?? [];
    if (!list || !first || first.data.some(({ id }) => id === item.id)) return list;
    return { ...list, pages: [{ ...first, data: [item, ...first.data] }, ...rest] };
  });
  // An answer that is already on its way does not know this item and would hide it again
  if (client.isFetching({ queryKey: itemKeys.lists }) > 0) {
    void client.cancelQueries({ queryKey: itemKeys.lists }).then(() => refreshLists(client));
  }
  void client.invalidateQueries({ queryKey: itemKeys.analysing });
}

export function refreshLists(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: itemKeys.lists });
}

/** After its analysis an item can match a filter that it did not match before. */
export function refreshFilteredLists(client: QueryClient): void {
  void client.invalidateQueries({
    queryKey: itemKeys.lists,
    predicate: ({ queryKey }) => Object.keys(queryKey.at(-1) ?? {}).length > 0,
  });
}
