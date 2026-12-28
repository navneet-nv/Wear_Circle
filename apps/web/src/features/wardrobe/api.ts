import {
  ItemPageSchema,
  ItemSchema,
  type Item,
  type ItemPage,
  type ListItemsQuery,
} from '@wearwise/shared';
import { z } from 'zod';
import type { ApiClient } from '@/lib/api-client';

/** What the user can filter by. A filter that is off is left out, never set to an empty value. */
export type ItemFilters = Partial<Pick<ListItemsQuery, 'slot' | 'color' | 'occasion' | 'q'>>;

const lists = ['items', 'list'] as const;
export const itemKeys = {
  lists,
  list: (filters: ItemFilters) => [...lists, filters] as const,
  analysing: ['items', 'analysing'] as const,
};

export function listItems(
  api: ApiClient,
  query: Partial<ListItemsQuery>,
  signal: AbortSignal,
): Promise<ItemPage> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) params.set(name, String(value));
  return api.request(`/items?${params.toString()}`, { schema: ItemPageSchema, signal });
}

export function getItem(api: ApiClient, id: string, signal: AbortSignal): Promise<Item> {
  return api.request(`/items/${id}`, { schema: ItemSchema, signal });
}

export function reanalyseItem(api: ApiClient, id: string): Promise<Item> {
  return api.request(`/items/${id}/reanalyse`, { method: 'POST', schema: ItemSchema });
}

export async function deleteItem(api: ApiClient, id: string): Promise<void> {
  await api.request(`/items/${id}`, { method: 'DELETE', schema: z.null() });
}

export function restoreItem(api: ApiClient, id: string): Promise<Item> {
  return api.request(`/items/${id}/restore`, { method: 'POST', schema: ItemSchema });
}
