import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RecommendRequest } from '@wearcircle/shared';
import { useRef } from 'react';
import { ApiError } from '@/lib/api-client';
import { useApiClient } from '@/lib/api-client-context';
import { askForOutfits, recommendationKeys } from '../api';

const CHECK_AGAIN_MS = 2000;
const MAX_CHECKS = 10;

/** The API is still working on this very question: our connection broke, not the request. */
const isStillWorking = (error: Error) =>
  error instanceof ApiError && error.problem?.type === 'urn:wearcircle:problem:request-in-progress';

/**
 * Asks for outfits. Trying the same question again after a failure continues the first try, so a
 * bad connection does not use up a second one of the day.
 */
export function useAsk() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const lastTry = useRef<{ question: string; key: string } | null>(null);

  return useMutation({
    mutationFn: (input: RecommendRequest) => {
      const question = JSON.stringify(input);
      if (lastTry.current?.question !== question) {
        lastTry.current = { question, key: crypto.randomUUID() };
      }
      return askForOutfits(api, input, lastTry.current.key);
    },
    // Without a connection it fails at once and says so, instead of waiting without a word
    networkMode: 'always',
    retry: (count, error) => isStillWorking(error) && count < MAX_CHECKS,
    retryDelay: CHECK_AGAIN_MS,
    onSuccess: (recommendation) => {
      lastTry.current = null;
      queryClient.setQueryData(recommendationKeys.detail(recommendation.id), recommendation);
    },
  });
}
