// #1000: the AI provider choice and its contracts, shared by api/ and web/. Import only from shared/.

/** NONE: scan and sommelier hidden. PRIVATE: Ollama only. PUBLIC: an online provider. */
export const AI_MODES = ['NONE', 'PRIVATE', 'PUBLIC'] as const;
export type AiMode = (typeof AI_MODES)[number];

export const AI_PROVIDERS = ['OPENROUTER', 'MISTRAL'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_NAMES: Record<AiProvider, string> = { OPENROUTER: 'OpenRouter', MISTRAL: 'Mistral' };

/** Used when the admin names no model. Both read images and text. */
export const AI_DEFAULT_MODELS: Record<AiProvider, string> = {
  OPENROUTER: 'google/gemma-4-31b-it:free',
  MISTRAL: 'mistral-small-latest',
};

/**
 * What the admin may let the sommelier read of each bottle in stock. The
 * category is always sent. Prices, places, notes and members never are.
 */
export const SOMMELIER_FIELDS = ['name', 'producer', 'vintage', 'style', 'grapes', 'region', 'maturity'] as const;
export type SommelierField = (typeof SOMMELIER_FIELDS)[number];

/** GET /api/ai/status: what the signed-in member can use, and where it is sent. */
export interface AiStatus {
  mode: AiMode;
  /** Set only in PUBLIC mode. */
  provider: AiProvider | null;
  /** Labels and receipts can be read now. */
  vision: boolean;
  /** The sommelier can be asked now. */
  sommelier: boolean;
}

export interface SommelierSuggestion {
  /** An inventory line of the asker's cellar. */
  itemId: string;
  reason: string;
}

export interface SommelierJob {
  id: string;
  status: 'processing' | 'done' | 'failed';
  suggestions: SommelierSuggestion[];
  error: AiFailureCode | null;
}

export const AI_FAILURE_CODES = ['AI_UNAVAILABLE', 'AI_TIMEOUT', 'AI_REFUSED', 'AI_LIMIT', 'AI_FAILED'] as const;
export type AiFailureCode = (typeof AI_FAILURE_CODES)[number];

/** The longest dish the sommelier is asked about. */
export const SOMMELIER_DISH_MAX = 200;
