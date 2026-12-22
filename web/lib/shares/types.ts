import type { GuestInventoryUpdatePayload, GuestItem, GuestTasting, GuestTastingPayload } from '@shared/shares';

export type ShareStatus = 'active' | 'expired' | 'revoked';

export interface GuestShare {
  id: string;
  label: string | null;
  inviteeName: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  hidePrices: boolean;
  hideNotes: boolean;
  cellarIds: string[];
  writeCellarIds: string[];
  collectionIds: string[];
  userId: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Returned only once, right after creation — the raw share link token.
 * The server only ever persists its hash (security fix), so it cannot be
 * retrieved again afterwards; the UI must surface it to the user immediately.
 */
export interface CreatedGuestShare extends GuestShare {
  token: string;
}

export interface ShareFormValues {
  label?: string;
  inviteeName?: string;
  expiresAt?: string | null;
  hidePrices: boolean;
  hideNotes: boolean;
  cellarIds: string[];
  writeCellarIds: string[];
  collectionIds: string[];
  /** #911: the account password, sent only when writeCellarIds is not empty. */
  password?: string;
}

export interface GuestShareMeta {
  id: string;
  expiresAt: string | null;
  hidePrices: boolean;
  hideNotes: boolean;
  cellarIds: string[];
  writeCellarIds: string[];
  collectionIds: string[];
  /** #471 (FEAT-109): the share's cellars by name, for the guest's lines. */
  cellars: Array<{ id: string; name: string }>;
}

export type { GuestInventoryUpdatePayload, GuestItem, GuestTasting, GuestTastingPayload };

export function getShareStatus(share: GuestShare): ShareStatus {
  if (share.revokedAt) return 'revoked';
  if (share.expiresAt && new Date(share.expiresAt) < new Date()) return 'expired';
  return 'active';
}
