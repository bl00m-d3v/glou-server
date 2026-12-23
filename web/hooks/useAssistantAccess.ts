import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AssistantAccess } from '@shared/assistant';
import { client } from '@/lib/api';

// #997: the member's token for an outside AI assistant.

const KEY = ['assistant-access'] as const;

export function useAssistantAccess() {
  return useQuery<AssistantAccess>({
    queryKey: KEY,
    queryFn: async () => (await client.get<AssistantAccess>('/user/assistant')).data,
  });
}

export function useCreateAssistantToken() {
  const queryClient = useQueryClient();
  return useMutation<{ token: string }, Error, { password: string; code?: string }>({
    // Said by the card.
    meta: { handlesError: true },
    mutationFn: async (body) => (await client.post<{ token: string }>('/user/assistant/token', body)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRevokeAssistantToken() {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, void>({
    mutationFn: async () => (await client.delete('/user/assistant/token')).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
