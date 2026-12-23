// #1000: the one adapter to every model, the OpenAI-compatible
// chat/completions format that Ollama, OpenRouter and Mistral all speak.
import type { AiFailureCode } from '../../../shared/ai';

export class AiError extends Error {
  constructor(public readonly code: AiFailureCode, cause?: unknown) {
    super(code, { cause });
    this.name = 'AiError';
  }
}

/** Where a request goes. Built by ai.service.ts, never from a request. */
export interface AiTarget {
  url: string;
  model: string;
  apiKey: string | null;
  timeoutMs: number;
}

export type AiContent =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

// Node's fetch gives up by itself after 300 s without response headers
// (undici's headersTimeout), before a longer timeout fires.
const FETCH_TIMEOUT_CODES = new Set(['UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);

function isFetchTimeout(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === 'object' && cause !== null && 'code' in cause && FETCH_TIMEOUT_CODES.has(String(cause.code));
}

function codeForStatus(status: number): AiFailureCode {
  if (status === 401 || status === 402 || status === 403) return 'AI_REFUSED';
  if (status === 429) return 'AI_LIMIT';
  // 404: the model is not pulled, or no longer offered. 502-504: a stopped service.
  if (status === 404 || (status >= 502 && status <= 504)) return 'AI_UNAVAILABLE';
  return 'AI_FAILED';
}

/** The model's reply as text. Throws {@link AiError}; the key never reaches an error or a log. */
export async function chatCompletion(target: AiTarget, content: AiContent[]): Promise<string> {
  const signal = AbortSignal.timeout(target.timeoutMs);
  const timedOut = (error: unknown) => signal.aborted || isFetchTimeout(error);
  let res: Response;
  try {
    res = await fetch(target.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: target.model, messages: [{ role: 'user', content }], stream: false }),
      // A redirect would carry the photo (and on some clients the key) elsewhere.
      redirect: 'error',
      signal,
    });
  } catch (error) {
    throw new AiError(timedOut(error) ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE', error);
  }

  if (!res.ok) throw new AiError(codeForStatus(res.status), new Error(`AI_REQUEST_FAILED_${res.status}`));

  let body: { choices?: { message?: { content?: unknown } }[] };
  try {
    body = (await res.json()) as typeof body;
  } catch (error) {
    throw new AiError(timedOut(error) ? 'AI_TIMEOUT' : 'AI_FAILED', error);
  }
  const reply = body.choices?.[0]?.message?.content;
  return typeof reply === 'string' ? reply : '';
}

/**
 * The first balanced `{...}` block of a reply, tolerant of prose or code
 * fences around it. `null` if there is none or it does not parse.
 */
export function extractFirstJsonBlock(text: string): unknown {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') depth++;
    if (ch === '}') {
      depth--;
      if (depth === 0) {
        const candidate = text.slice(start, i + 1);
        try {
          return JSON.parse(candidate);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}
