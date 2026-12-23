// #1002: a receipt or an invoice (photo, screenshot or PDF) read by the vision
// model. The lines are only proposed: the member reviews each one.
import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { toCategory } from '../lib/category';
import { extractFirstJsonBlock } from '../lib/ai-client';
import { askVision, normalizeRawExtraction, OcrError, type ScanImage } from './ocr.service';
import { RECEIPT_MAX_LINES, RECEIPT_MAX_PAGES, type ReceiptData, type ReceiptLine } from '../../../shared/scan';

const run = promisify(execFile);

const PROMPT = `This is a page of a shop receipt or an invoice. List the wines, sparkling wines, spirits and cigars bought. Ignore everything else (food, deposits, delivery, discounts, totals). Respond with ONLY one JSON object:
{
  "shop": string or null,
  "date": "YYYY-MM-DD" or null,
  "currency": ISO 4217 code or null,
  "lines": [{ "name": string, "producer": string or null, "vintage": number or null, "category": "wine" | "sparkling" | "spirit" | "cigar" | null, "contenance": string or null, "quantity": number, "unitPrice": price of one or null }]
}
Do not guess: use null for what is not written. Respond with JSON only.`;

/** The pages of a PDF as PNG images (poppler's pdftoppm), at most {@link RECEIPT_MAX_PAGES}. */
export async function pdfPages(pdfPath: string): Promise<ScanImage[]> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'glou-receipt-'));
  try {
    // No shell; bounded in pages, size and time: the file comes from a member.
    await run(
      'pdftoppm',
      ['-png', '-f', '1', '-l', String(RECEIPT_MAX_PAGES), '-scale-to', '1600', path.resolve(pdfPath), path.join(dir, 'page')],
      { timeout: 30_000, maxBuffer: 1024 * 1024 },
    );
    const files = (await fs.readdir(dir)).sort();
    if (files.length === 0) throw new Error('NO_PAGE');
    return await Promise.all(files.map(async (file) => ({
      base64: (await fs.readFile(path.join(dir, file))).toString('base64'),
      mime: 'image/png',
    })));
  } catch (error) {
    throw new OcrError('SCAN_PDF_UNREADABLE', error);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const text = (value: unknown, max: number): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

/** A number, also when written "12,50". */
function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' ? Number(value.replace(',', '.').replace(/[^\d.-]/g, '') || NaN) : NaN;
}

function toLine(raw: unknown): ReceiptLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fields = normalizeRawExtraction({ ...obj, category: typeof obj.category === 'string' ? toCategory(obj.category) : null });
  if (!fields.name && !fields.producer) return null;
  const quantity = Math.round(toNumber(obj.quantity));
  const price = Math.round(toNumber(obj.unitPrice) * 100) / 100;
  return {
    ...fields,
    quantity: quantity >= 1 && quantity <= 999 ? quantity : 1,
    ...(price >= 0 && price < 1_000_000 ? { unitPrice: price } : {}),
  };
}

/** One page's reply, keeping only what has the expected shape. */
export function parseReceiptReply(reply: string): ReceiptData {
  const raw = extractFirstJsonBlock(reply);
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const date = text(obj.date, 10);
  const currency = text(obj.currency, 3)?.toUpperCase();
  return {
    shop: text(obj.shop, 200),
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date) ? date : undefined,
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : undefined,
    lines: (Array.isArray(obj.lines) ? obj.lines : []).map(toLine).filter((line): line is ReceiptLine => line !== null),
  };
}

/** Reads the pages one after the other; shop, date and currency from the first page naming them. */
export async function analyzeReceipt(pages: ScanImage[]): Promise<ReceiptData> {
  const result: ReceiptData = { lines: [] };
  for (const page of pages) {
    const data = parseReceiptReply(await askVision(PROMPT, page));
    result.shop ??= data.shop;
    result.date ??= data.date;
    result.currency ??= data.currency;
    result.lines.push(...data.lines);
  }
  result.lines = result.lines.slice(0, RECEIPT_MAX_LINES);
  return result;
}
