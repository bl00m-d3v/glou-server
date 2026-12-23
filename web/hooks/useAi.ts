'use client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { aiClient } from '@/lib/ai/client';
import { qk } from '@/lib/queryKeys';
import type { SommelierJob } from '@shared/ai';

/** #1000: the instance's AI choice; `data` is undefined until known. */
export function useAiStatus() {
  return useQuery({ queryKey: qk.ai.status, queryFn: () => aiClient.getStatus(), staleTime: 60_000 });
}

export function useAskSommelier() {
  return useMutation<{ jobId: string }, Error, { dish: string; language: 'fr' | 'en' }>({
    // Said by SommelierPanel.
    meta: { handlesError: true },
    mutationFn: ({ dish, language }) => aiClient.askSommelier(dish, language),
  });
}

export function useSommelierJob(jobId: string | null) {
  return useQuery<SommelierJob>({
    queryKey: qk.ai.sommelier(jobId),
    queryFn: () => aiClient.getSommelierJob(jobId as string),
    enabled: !!jobId,
    refetchInterval: (query) => (query.state.data && query.state.data.status !== 'processing' ? false : 1500),
  });
}
