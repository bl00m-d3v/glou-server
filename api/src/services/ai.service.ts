// #1000: which model answers, according to the admin's choice.
import crypto from 'crypto';
import { AiError, type AiTarget } from '../lib/ai-client';
import { AI_DEFAULT_MODELS, type AiProvider, type AiStatus } from '../../../shared/ai';
import { systemConfigService } from './system-config.service';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://ollama:11434';
const OLLAMA_MODELS = {
  vision: process.env.OLLAMA_MODEL ?? 'moondream',
  text: process.env.OLLAMA_TEXT_MODEL ?? 'qwen2.5:1.5b',
} as const;

/** Fixed addresses: an admin chooses a provider, never a URL. */
const PUBLIC_URLS: Record<AiProvider, string> = {
  OPENROUTER: 'https://openrouter.ai/api/v1/chat/completions',
  MISTRAL: 'https://api.mistral.ai/v1/chat/completions',
};
const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
const OPENROUTER_KEYS_URL = 'https://openrouter.ai/api/v1/auth/keys';

// Models on a home CPU take minutes; OLLAMA_TIMEOUT_MS overrides.
const DEFAULT_OLLAMA_TIMEOUT_MS = 600_000;
const PUBLIC_TIMEOUT_MS = 120_000;
const parsedTimeout = Number(process.env.OLLAMA_TIMEOUT_MS);
const OLLAMA_TIMEOUT_MS = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : DEFAULT_OLLAMA_TIMEOUT_MS;

// #639: the `ollama` service only runs with `--profile scan`. The probe gates
// every entry point, so it must answer fast and is cached.
const AVAILABILITY_TIMEOUT_MS = 3_000;
const AVAILABILITY_CACHE_MS = 30_000;

/** The OpenRouter code expires after 10 minutes. */
const PKCE_TTL_MS = 10 * 60 * 1000;

export type AiUse = 'vision' | 'text';

// The in-flight or settled probe: concurrent checks share it, and a reset
// cannot be overwritten by a probe started before it.
let probe: { models: Promise<string[]>; startedAt: number } | null = null;

async function probeOllama(): Promise<string[]> {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS) });
    if (!res.ok) return [];
    const body = (await res.json()) as { models?: { name?: unknown }[] };
    return (body.models ?? []).map((m) => m.name).filter((name): name is string => typeof name === 'string');
  } catch {
    return [];
  }
}

function pulledModels(): Promise<string[]> {
  if (!probe || Date.now() - probe.startedAt >= AVAILABILITY_CACHE_MS) {
    probe = { models: probeOllama(), startedAt: Date.now() };
  }
  return probe.models;
}

/** Ollama lists `moondream` as `moondream:latest`; a tag must match exactly. */
async function isPulled(model: string): Promise<boolean> {
  return (await pulledModels()).some((name) => (model.includes(':') ? name === model : name === model || name.startsWith(`${model}:`)));
}

/** Forgets the cached probe, so the next request re-checks the service. */
export function resetAiAvailabilityCache(): void {
  probe = null;
}

const base64url = (bytes: Buffer) => bytes.toString('base64url');

export const aiService = {
  /**
   * Where a request of this kind goes now. Throws AI_UNAVAILABLE when the
   * admin chose none, or an online provider has no key.
   */
  async target(use: AiUse): Promise<AiTarget> {
    const cfg = await systemConfigService.getAi();
    if (cfg.mode === 'PRIVATE') {
      return { url: `${OLLAMA_URL}/v1/chat/completions`, model: OLLAMA_MODELS[use], apiKey: null, timeoutMs: OLLAMA_TIMEOUT_MS };
    }
    if (cfg.mode === 'PUBLIC' && cfg.apiKey) {
      return {
        url: PUBLIC_URLS[cfg.provider],
        model: cfg.model ?? AI_DEFAULT_MODELS[cfg.provider],
        apiKey: cfg.apiKey,
        timeoutMs: PUBLIC_TIMEOUT_MS,
      };
    }
    throw new AiError('AI_UNAVAILABLE');
  },

  async isAvailable(use: AiUse): Promise<boolean> {
    const cfg = await systemConfigService.getAi();
    if (cfg.mode === 'PRIVATE') return isPulled(OLLAMA_MODELS[use]);
    return cfg.mode === 'PUBLIC' && cfg.apiKey !== null;
  },

  async status(): Promise<AiStatus> {
    const cfg = await systemConfigService.getAi();
    return {
      mode: cfg.mode,
      provider: cfg.mode === 'PUBLIC' ? cfg.provider : null,
      vision: await this.isAvailable('vision'),
      sommelier: await this.isAvailable('text'),
    };
  },

  /**
   * « Sign in with OpenRouter » (OAuth PKCE, no app registration): keeps the
   * verifier and returns the address to open. Without a `callback_url` added
   * by the caller, OpenRouter shows the code for the admin to paste.
   */
  async startOpenRouterSignIn(userId: string): Promise<string> {
    const verifier = base64url(crypto.randomBytes(48));
    await systemConfigService.setOpenRouterPkce(userId, verifier);
    const url = new URL(OPENROUTER_AUTH_URL);
    url.searchParams.set('code_challenge', base64url(crypto.createHash('sha256').update(verifier).digest()));
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('key_label', 'Glou');
    return url.toString();
  },

  /** Exchanges the code for a key, for the admin who started the sign-in. */
  async finishOpenRouterSignIn(userId: string, code: string): Promise<void> {
    const pending = await systemConfigService.getOpenRouterPkce();
    if (!pending || pending.userId !== userId || Date.now() - pending.startedAt.getTime() > PKCE_TTL_MS) {
      throw new Error('AI_SIGN_IN_EXPIRED');
    }
    let key: unknown;
    try {
      const res = await fetch(OPENROUTER_KEYS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, code_verifier: pending.verifier, code_challenge_method: 'S256' }),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) key = ((await res.json()) as { key?: unknown }).key;
    } catch (error) {
      console.error('[ai] OpenRouter key exchange failed:', error);
    }
    if (typeof key !== 'string' || !key) throw new Error('AI_SIGN_IN_FAILED');
    await systemConfigService.saveOpenRouterKey(userId, key);
  },
};
