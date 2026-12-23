import { InventoryCategory } from '@/lib/inventory/types';
import type { ReceiptData } from '@shared/scan';

// ─── FEAT-04: Scan Étiquette & Ajout Express ─────────────────────────────────

export type ScanJobStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface ScanExtractedData {
  name?: string;
  producer?: string;
  vintage?: number;
  category?: InventoryCategory;
  contenance?: string;
}

export interface ScanJob {
  id: string;
  userId: string;
  imagePath: string;
  status: ScanJobStatus;
  /** #1002: what the job reads. */
  kind: 'label' | 'receipt';
  extractedData: (ScanExtractedData & Partial<ReceiptData>) | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}
