import { RecommendationSchema, type Recommendation, type RecommendRequest } from '@wearwise/shared';
import type { ApiClient } from '@/lib/api-client';

// The API answers within 17 seconds, even when the AI is at its slowest
const ANSWER_TIMEOUT_MS = 25_000;

export const recommendationKeys = {
  detail: (id: string) => ['recommendations', 'detail', id] as const,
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
