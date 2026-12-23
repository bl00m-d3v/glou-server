import { z } from 'zod';
import { categorySchema, toCategory } from '../lib/category';
import { AiError, chatCompletion, extractFirstJsonBlock, type AiContent } from '../lib/ai-client';
import { aiService, resetAiAvailabilityCache } from './ai.service';
import type { ScanFailureCode } from '../../../shared/scan';
import type { AiFailureCode } from '../../../shared/ai';

export { extractFirstJsonBlock };

// ─── FEAT-04: label reading by a vision model ────────────────────────────────
// #1000: the model is the admin's choice (ai.service.ts): Ollama on this
// server, or an online provider.

/** A scan failure whose cause can be told to the user. */
export class OcrError extends Error {
  constructor(public readonly code: ScanFailureCode, cause?: unknown) {
    super(code, { cause });
    this.name = 'OcrError';
  }
}

const SCAN_CODES: Record<AiFailureCode, ScanFailureCode> = {
  AI_UNAVAILABLE: 'SCAN_UNAVAILABLE',
  AI_TIMEOUT: 'SCAN_TIMEOUT',
  AI_REFUSED: 'SCAN_REFUSED',
  AI_LIMIT: 'SCAN_PROVIDER_LIMIT',
  AI_FAILED: 'SCAN_FAILED',
};

/** True when labels and receipts can be read now. */
export function isScanAvailable(): Promise<boolean> {
  return aiService.isAvailable('vision');
}

export interface ScanImage {
  base64: string;
  mime: string;
}

/** The vision model's reply about an image; failures as {@link OcrError}. */
export async function askVision(prompt: string, image: ScanImage): Promise<string> {
  const content: AiContent[] = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.base64}` } },
  ];
  try {
    return await chatCompletion(await aiService.target('vision'), content);
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    if (error.code === 'AI_UNAVAILABLE') resetAiAvailabilityCache();
    throw new OcrError(SCAN_CODES[error.code], error.cause);
  }
}

export const ocrExtractedDataSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  producer: z.string().min(1).max(200).optional(),
  vintage: z.number().int().min(1000).max(2100).optional(),
  category: categorySchema.optional(),
  contenance: z.string().max(50).optional(),
});

export type OcrExtractedData = z.infer<typeof ocrExtractedDataSchema>;

const PROMPT = `You are looking at a photo of a wine, spirit, or cigar label. Extract the following information and respond with ONLY a single JSON object, no other text, no markdown code fences:
{
  "name": string or null — the product/cuvée name,
  "producer": string or null — the producer/domain/distillery/brand,
  "vintage": number or null — the vintage year (4 digits) if visible,
  "category": one of "wine", "sparkling", "spirit", "cigar", or null,
  "contenance": string or null — the volume/size as printed (e.g. "75cl", "70cl", "50cl")
}
If a field is not visible or you are unsure, use null for that field. Do not guess. Respond with JSON only.`;

/**
 * Best-effort normalization of the raw parsed JSON into our known shape:
 * coerces loose types (vintage as a numeric string, category free text) and
 * drops anything that still doesn't fit, rather than failing the whole
 * extraction because of one bad field.
 */
export function normalizeRawExtraction(raw: unknown): OcrExtractedData {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const result: OcrExtractedData = {};

  if (typeof obj.name === 'string' && obj.name.trim()) result.name = obj.name.trim().slice(0, 200);
  if (typeof obj.producer === 'string' && obj.producer.trim()) result.producer = obj.producer.trim().slice(0, 200);

  const rawVintage = obj.vintage;
  const vintageNum = typeof rawVintage === 'number' ? rawVintage : typeof rawVintage === 'string' ? parseInt(rawVintage, 10) : NaN;
  if (Number.isInteger(vintageNum) && vintageNum >= 1000 && vintageNum <= 2100) result.vintage = vintageNum;

  // #596: the same category words as the CSV import (lib/category.ts).
  const category = typeof obj.category === 'string' ? toCategory(obj.category) : null;
  if (category) result.category = category;

  if (typeof obj.contenance === 'string' && obj.contenance.trim()) result.contenance = obj.contenance.trim().slice(0, 50);

  const parsed = ocrExtractedDataSchema.safeParse(result);
  return parsed.success ? parsed.data : {};
}

/**
 * The label photo's best-effort fields. A model replying with garbage gives
 * `{}` (the job ends 'done' with an empty form); only a failure to reach or
 * read the model throws, as an {@link OcrError} (#639).
 */
export async function analyzeLabelImage(image: ScanImage): Promise<OcrExtractedData> {
  const rawText = await askVision(PROMPT, image);
  const extracted = normalizeRawExtraction(extractFirstJsonBlock(rawText));

  // Otherwise invisible: nobody could tell an unreadable label from a reply
  // that did not parse (#292).
  if (Object.keys(extracted).length === 0) {
    console.warn(`[ocr] No usable fields extracted from model response: ${rawText.slice(0, 300)}`);
  }

  return extracted;
}
