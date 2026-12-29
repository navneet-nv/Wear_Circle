import {
  DeletedItemsSchema,
  ItemPageSchema,
  ItemSchema,
  ItemSummarySchema,
  type DeletedItems,
  type Item,
  type ItemPage,
  type ItemSummary,
  type ListItemsQuery,
  type UpdateItem,
} from '@wearcircle/shared';
import { z } from 'zod';
import type { ApiClient } from '@/lib/api-client';

/** What the user can filter by. A filter that is off is left out, never set to an empty value. */
export type ItemFilters = Partial<Pick<ListItemsQuery, 'slot' | 'color' | 'occasion' | 'q'>> & {
  status?: 'archived' | undefined;
};

const all = ['items'] as const;
const lists = [...all, 'list'] as const;
export const itemKeys = {
  all,
  lists,
  list: (filters: ItemFilters) => [...lists, filters] as const,
  detail: (id: string) => ['items', 'detail', id] as const,
  deleted: ['items', 'deleted'] as const,
  analysing: ['items', 'analysing'] as const,
  summary: ['items', 'summary'] as const,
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

export function listDeletedItems(api: ApiClient, signal: AbortSignal): Promise<DeletedItems> {
  return api.request('/items/deleted', { schema: DeletedItemsSchema, signal });
}

/** How many items can be worn now, in all and of each kind. */
export function getItemSummary(api: ApiClient, signal: AbortSignal): Promise<ItemSummary> {
  return api.request('/items/summary', { schema: ItemSummarySchema, signal });
}

export function getItem(api: ApiClient, id: string, signal: AbortSignal): Promise<Item> {
  return api.request(`/items/${encodeURIComponent(id)}`, { schema: ItemSchema, signal });
}

export function updateItem(api: ApiClient, id: string, patch: UpdateItem): Promise<Item> {
  return api.request(`/items/${id}`, { method: 'PATCH', body: patch, schema: ItemSchema });
}

/** `replaceEdits` lets the AI overwrite what the user has changed. The API refuses otherwise. */
export function reanalyseItem(
  api: ApiClient,
  { id, replaceEdits }: { id: string; replaceEdits: boolean },
): Promise<Item> {
  const query = replaceEdits ? '?force=true' : '';
  return api.request(`/items/${id}/reanalyse${query}`, { method: 'POST', schema: ItemSchema });
}

export async function deleteItem(api: ApiClient, id: string): Promise<void> {
  await api.request(`/items/${id}`, { method: 'DELETE', schema: z.null() });
}

export function restoreItem(api: ApiClient, id: string): Promise<Item> {
  return api.request(`/items/${id}/restore`, { method: 'POST', schema: ItemSchema });
}
