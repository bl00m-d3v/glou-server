// #1028: the optional record of one bottle. Import only from shared/.

/** Why a bottle with a record is no longer in the cellar. */
export const BOTTLE_LEFT_REASONS = ['consumed', 'given', 'lost'] as const;
export type BottleLeftReason = (typeof BOTTLE_LEFT_REASONS)[number];

export interface BottleRecordView {
  id: string;
  /** `YYYY-MM-DD`. */
  acquiredAt: string | null;
  source: string | null;
  price: number | null;
  note: string | null;
  leftAt: string | null;
  leftReason: BottleLeftReason | null;
}

export interface BottleRecordList {
  records: BottleRecordView[];
  /** Bottles of the wine in the cellar: the count is the reference. */
  inStock: number;
  /**
   * Records still "in the cellar" beyond that count: a bottle with a record
   * left without saying which. The member picks.
   */
  unresolved: number;
}

/** A scanned label (#1030): the record, the wine it names and what is left of it. */
export interface ScannedBottle {
  record: BottleRecordView;
  product: { id: string; name: string; producer: string; vintage: number | null };
  inStock: number;
}

export const BOTTLE_RECORD_LIMITS = { source: 100, note: 1000 } as const;
