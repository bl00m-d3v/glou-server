// #639: label-scan contracts (FEAT-04/FEAT-88) shared by api/ and web/. Import only from shared/.

/**
 * Why a scan job failed, stored in `ScanJob.errorMessage`. The raw cause
 * (network error, HTTP status) stays in the server logs only.
 */
export const SCAN_FAILURE_CODES = [
  'SCAN_UNAVAILABLE', 'SCAN_TIMEOUT', 'SCAN_INTERRUPTED', 'SCAN_FAILED',
  // #1000: an online provider refused the key, or its quota is spent.
  'SCAN_REFUSED', 'SCAN_PROVIDER_LIMIT',
  // #1002: a PDF that cannot be turned into pages.
  'SCAN_PDF_UNREADABLE',
] as const;
export type ScanFailureCode = (typeof SCAN_FAILURE_CODES)[number];

/** #1002: the pages of a PDF receipt that are read. */
export const RECEIPT_MAX_PAGES = 5;
export const RECEIPT_MAX_LINES = 60;

/** #1002: one product line read on a receipt or an invoice. */
export interface ReceiptLine {
  name?: string;
  producer?: string;
  vintage?: number;
  category?: 'wine' | 'sparkling' | 'spirit' | 'cigar';
  contenance?: string;
  quantity: number;
  /** Price of one, in the receipt's currency. */
  unitPrice?: number;
}

export interface ReceiptData {
  shop?: string;
  /** YYYY-MM-DD. */
  date?: string;
  /** ISO 4217. */
  currency?: string;
  lines: ReceiptLine[];
}

/** Body of GET /api/scan/status. */
export interface ScanStatus {
  /** The recognition service answers and its vision model is pulled. */
  available: boolean;
}

/** Error codes POST /api/scan answers with, besides the generic upload ones. */
export const SCAN_UPLOAD_ERROR_CODES = {
  unavailable: 'SCAN_UNAVAILABLE',
  rateLimited: 'SCAN_RATE_LIMITED',
  /** #609: too many scans already wait for the model, every member included. */
  busy: 'SCAN_BUSY',
} as const;
