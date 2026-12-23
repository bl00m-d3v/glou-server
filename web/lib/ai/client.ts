import { client } from '@/lib/api';
import type { AiStatus, SommelierJob } from '@shared/ai';

// ─── #1000: AI API client ────────────────────────────────────────────────────

export const aiClient = {
  async getStatus(): Promise<AiStatus> {
    const { data } = await client.get<AiStatus>('/ai/status');
    return data;
  },

  async askSommelier(dish: string, language: 'fr' | 'en'): Promise<{ jobId: string }> {
    const { data } = await client.post<{ jobId: string }>('/ai/sommelier', { dish, language });
    return data;
  },

  async getSommelierJob(jobId: string): Promise<SommelierJob> {
    const { data } = await client.get<SommelierJob>(`/ai/sommelier/${jobId}`);
    return data;
  },
};
