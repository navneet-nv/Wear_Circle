import { RecommendRequestSchema, type RecommendRequest } from '@wearcircle/shared';

export const RECOMMEND_PATH = '/app/recommend';
export const answerPath = (id: string) => `${RECOMMEND_PATH}/${id}`;

/** Marks a visit that follows the question directly, so the answer is announced. */
export const JUST_ASKED = 'just-asked';

/** Opens the question again to change it. Old browser history can hold anything, so it is checked. */
export const askAgainState = (input: RecommendRequest) => ({ input });
export function inputFromState(state: unknown): RecommendRequest | null {
  if (typeof state !== 'object' || state === null || !('input' in state)) return null;
  return RecommendRequestSchema.safeParse(state.input).data ?? null;
}
