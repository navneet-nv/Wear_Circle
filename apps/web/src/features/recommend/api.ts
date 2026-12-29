import {
  RecommendationPageSchema,
  RecommendationSchema,
  SwapOptionsSchema,
  type Rating,
  type Recommendation,
  type RecommendationPage,
  type RecommendRequest,
  type Swap,
  type SwapOptions,
} from '@wearcircle/shared';
import type { ApiClient } from '@/lib/api-client';

// The API answers within 17 seconds, even when the AI is at its slowest
const ANSWER_TIMEOUT_MS = 25_000;

export const recommendationKeys = {
  list: ['recommendations', 'list'] as const,
  detail: (id: string) => ['recommendations', 'detail', id] as const,
  swaps: (id: string, index: number, itemId: string) =>
    ['recommendations', 'swaps', id, index, itemId] as const,
};

export function askForOutfits(
  api: ApiClient,
  input: RecommendRequest,
  idempotencyKey: string,
): Promise<Recommendation> {
  return api.request('/recommendations', {
    method: 'POST',
    body: input,
    schema: RecommendationSchema,
    idempotencyKey,
    timeoutMs: ANSWER_TIMEOUT_MS,
  });
}

export function getRecommendation(
  api: ApiClient,
  id: string,
  signal: AbortSignal,
): Promise<Recommendation> {
  const path = `/recommendations/${encodeURIComponent(id)}`;
  return api.request(path, { schema: RecommendationSchema, signal });
}

export function listRecommendations(
  api: ApiClient,
  cursor: string | null,
  signal: AbortSignal,
): Promise<RecommendationPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return api.request(`/recommendations${query}`, { schema: RecommendationPageSchema, signal });
}

/** Null takes an earlier rating back. */
export function rateOutfit(
  api: ApiClient,
  id: string,
  rating: { index: number; value: Rating | null },
): Promise<Recommendation> {
  const path = `/recommendations/${id}/feedback`;
  return api.request(path, { method: 'POST', body: { rating }, schema: RecommendationSchema });
}

/** Other items that can take the place of a piece, best first. */
export function findSwaps(
  api: ApiClient,
  { id, index, itemId }: { id: string; index: number; itemId: string },
  signal: AbortSignal,
): Promise<SwapOptions> {
  return api.request(`/recommendations/${id}/outfits/${index}/swap`, {
    method: 'POST',
    body: { replace: itemId },
    schema: SwapOptionsSchema,
    signal,
  });
}

export function swapPiece(
  api: ApiClient,
  id: string,
  index: number,
  swap: Swap,
): Promise<Recommendation> {
  const path = `/recommendations/${id}/outfits/${index}`;
  return api.request(path, { method: 'PATCH', body: swap, schema: RecommendationSchema });
}
