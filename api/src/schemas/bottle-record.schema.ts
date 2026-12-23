import { z } from 'zod';
import { BOTTLE_LEFT_REASONS, BOTTLE_RECORD_LIMITS } from '../../../shared/bottle-record';
import { inPurchaseYears } from './import.schema';

/** #1028: the facts of one bottle; every one is optional. */
export const bottleRecordSchema = z.object({
  acquiredAt: z.iso.date().refine(inPurchaseYears, 'INVALID_PURCHASE_DATE').nullable().optional(),
  source: z.string().trim().max(BOTTLE_RECORD_LIMITS.source).nullable().optional(),
  price: z.number().min(0).max(1_000_000_000).nullable().optional(),
  note: z.string().trim().max(BOTTLE_RECORD_LIMITS.note).nullable().optional(),
});

/** An edit, or the bottle leaving (`leftReason`) or coming back (`leftReason: null`). */
export const bottleRecordPatchSchema = bottleRecordSchema.extend({
  leftReason: z.enum(BOTTLE_LEFT_REASONS).nullable().optional(),
});

export type BottleRecordInput = z.infer<typeof bottleRecordSchema>;
export type BottleRecordPatch = z.infer<typeof bottleRecordPatchSchema>;
