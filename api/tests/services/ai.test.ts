import { describe, it, expect, beforeEach, vi } from 'vitest';

// #1000: where a photo or a question goes, and that an API key goes nowhere else.

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const config = {
  mode: 'NONE', provider: 'OPENROUTER', model: null as string | null, apiKey: null as string | null, sommelierFields: [] as string[],
};
const pkce = vi.fn();
const saveKey = vi.fn();
vi.mock('../../src/services/system-config.service', () => ({
  systemConfigService: {
    getAi: vi.fn(async () => config),
    setOpenRouterPkce: vi.fn(),
    getOpenRouterPkce: () => pkce(),
    saveOpenRouterKey: (...args: unknown[]) => saveKey(...args),
  },
}));

import { aiService, resetAiAvailabilityCache } from '../../src/services/ai.service';
import { chatCompletion } from '../../src/lib/ai-client';

beforeEach(() => {
  vi.clearAllMocks();
  resetAiAvailabilityCache();
  Object.assign(config, { mode: 'NONE', provider: 'OPENROUTER', model: null, apiKey: null });
});

describe('aiService.target', () => {
  it('sends nothing anywhere when the admin chose None', async () => {
    await expect(aiService.target('vision')).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    await expect(aiService.status()).resolves.toMatchObject({ mode: 'NONE', provider: null, vision: false, sommelier: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps Private on Ollama, with a model per use and no key', async () => {
    config.mode = 'PRIVATE';
    config.apiKey = 'sk-secret';
    await expect(aiService.target('vision')).resolves.toMatchObject({ url: 'http://ollama:11434/v1/chat/completions', model: 'moondream', apiKey: null });
    await expect(aiService.target('text')).resolves.toMatchObject({ model: 'qwen2.5:1.5b' });
  });

  it('uses the provider, its default model and the admin model if named', async () => {
    Object.assign(config, { mode: 'PUBLIC', apiKey: 'sk-secret' });
    await expect(aiService.target('vision')).resolves.toMatchObject({
      url: 'https://openrouter.ai/api/v1/chat/completions', model: 'google/gemma-4-31b-it:free', apiKey: 'sk-secret',
    });
    Object.assign(config, { provider: 'MISTRAL', model: 'other' });
    await expect(aiService.target('text')).resolves.toMatchObject({ url: 'https://api.mistral.ai/v1/chat/completions', model: 'other' });
  });

  it('is unavailable online without a key', async () => {
    config.mode = 'PUBLIC';
    await expect(aiService.isAvailable('vision')).resolves.toBe(false);
    await expect(aiService.target('vision')).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });
});

describe('chatCompletion', () => {
  const target = { url: 'https://api.mistral.ai/v1/chat/completions', model: 'm', apiKey: 'sk-secret', timeoutMs: 1000 };

  it('sends the key as a bearer token and follows no redirect', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] })));
    await expect(chatCompletion(target, [{ type: 'text', text: 'hi' }])).resolves.toBe('ok');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'error', headers: { Authorization: 'Bearer sk-secret' } });
  });

  it.each([[401, 'AI_REFUSED'], [402, 'AI_REFUSED'], [429, 'AI_LIMIT'], [404, 'AI_UNAVAILABLE'], [500, 'AI_FAILED']])(
    'turns HTTP %i into %s, without the key in the error',
    async (status, code) => {
      fetchMock.mockResolvedValue(new Response('sk-secret', { status }));
      const error = await chatCompletion(target, []).then(() => null, (e: unknown) => e);
      expect(error).toMatchObject({ code });
      expect(String((error as { cause?: unknown }).cause)).not.toContain('sk-secret');
    },
  );
});

describe('OpenRouter sign-in', () => {
  const started = { verifier: 'v', userId: 'admin', startedAt: new Date() };

  it('asks for a PKCE S256 challenge and no callback (the caller adds its own)', async () => {
    const url = new URL(await aiService.startOpenRouterSignIn('admin'));
    expect(url.origin + url.pathname).toBe('https://openrouter.ai/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/);
    expect(url.searchParams.has('callback_url')).toBe(false);
  });

  it.each([
    ['another admin', { ...started, userId: 'someone' }],
    ['more than 10 minutes later', { ...started, startedAt: new Date(Date.now() - 11 * 60_000) }],
    ['when none was started', null],
  ])('refuses the code for %s', async (_label, pending) => {
    pkce.mockResolvedValue(pending);
    await expect(aiService.finishOpenRouterSignIn('admin', 'c')).rejects.toThrow('AI_SIGN_IN_EXPIRED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves the key the code is exchanged for', async () => {
    pkce.mockResolvedValue(started);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ key: 'sk-or-new' })));
    await aiService.finishOpenRouterSignIn('admin', 'c');
    expect(saveKey).toHaveBeenCalledWith('admin', 'sk-or-new');
  });
});
