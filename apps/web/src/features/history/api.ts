import {
  WearLogPageSchema,
  WearLogSchema,
  type CreateWearLog,
  type WearLog,
  type WearLogPage,
} from '@wearcircle/shared';
import { z } from 'zod';
import type { ApiClient } from '@/lib/api-client';

export const wearLogKeys = { list: ['wearlogs', 'list'] as const };

export function wearOutfit(api: ApiClient, request: CreateWearLog): Promise<WearLog> {
  return api.request('/wearlogs', { method: 'POST', body: request, schema: WearLogSchema });
}

export async function removeWearLog(api: ApiClient, id: string): Promise<void> {
  await api.request(`/wearlogs/${id}`, { method: 'DELETE', schema: z.null() });
}

export function listWearLogs(
  api: ApiClient,
  cursor: string | null,
  signal: AbortSignal,
): Promise<WearLogPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return api.request(`/wearlogs${query}`, { schema: WearLogPageSchema, signal });
}
