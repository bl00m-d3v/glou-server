// #486: guest link contracts shared by api/ and web/. Import only from shared/.
import type { VivinoTaste } from './enrichment';

/**
 * A guest link as the admin sees it (GET /api/admin/shares): who made it, for
 * whom, what it opens and until when. Never the link or its token.
 * Dates are ISO strings on the wire.
 */
export interface AdminGuestShare {
  id: string;
  label: string | null;
  inviteeName: string | null;
  expiresAt: string | Date | null;
  hidePrices: boolean;
  hideNotes: boolean;
  /** Cellars it opens; none and no collection means the whole cellar (links made before #119). */
  cellarCount: number;
  /** Cellars where the guest may also change bottles. */
  writeCellarCount: number;
  collectionCount: number;
  /** By name, in the link's order; one deleted since is left out, so a list can be shorter than its count. */
  cellars: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  createdAt: string | Date;
  /**
   * The member who made it; username null only if that account is gone. A
   * deactivated owner's links no longer open (#486), but come back if the
   * account is reactivated, unless revoked.
   */
  owner: { id: string; username: string | null; displayName: string | null; isActive: boolean };
}

/**
 * Restricted patch a guest with write access on a cellar may submit (FEAT-37):
 * #471 (FEAT-109) one copy opened, drunk or smoked, the level of an opened bottle.
 */
export interface GuestInventoryUpdatePayload {
  isOpened?: boolean;
  openedAt?: string | null;
  fillLevel?: number | null;
  smokeOne?: true;
  /** Decision #471 point 68: « Annuler » of the guest's own move, just made — alone. */
  undo?: true;
}

/**
 * A copy in stock as the guest showcase lists it (GET /api/guest/:token/inventory):
 * the unit with its family's description; prices, purchase day and notes
 * absent when the share hides them.
 */
export interface GuestItem {
  id: string;
  productId: string;
  name: string;
  producer: string;
  category: string;
  vintage?: number | null;
  region?: string | null;
  photoUrl?: string | null;
  notes?: string | null;
  // FEAT-121: what a source read, shown to a guest read only (prices hidden by the share are absent).
  fieldSources?: Partial<Record<string, unknown>> | null;
  vivinoRating?: number | null;
  vivinoRatingCount?: number | null;
  vivinoRatingReadAt?: string | null;
  seenPrice?: number | null;
  seenPriceCurrency?: string | null;
  seenPriceReadAt?: string | null;
  vivinoTaste?: VivinoTaste | null;
  vivinoTasteReadAt?: string | null;
  location?: string | null;
  bottleSize?: string | null;
  purchasePrice?: number | null;
  estimatedValue?: number | null;
  purchasedAt?: string | null;
  quantity: number | null;
  cigarsPerBox?: number | null;
  cigarsLeft?: number | null;
  isOpened: boolean;
  fillLevel?: number | null;
  openedAt?: string | null;
  cellarId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * #471 (FEAT-109 c3, D16): a tasting a guest notes on a wine of a cellar
 * shared with write access (POST /api/guest/:token/tastings).
 */
export interface GuestTastingPayload {
  productId?: string;
  itemId?: string;
  tastedAt?: string;
  rating?: number | null;
  notes?: string;
  foodPairing?: string;
}

/** The tasting stored, as POST /api/guest/:token/tastings answers it. */
export interface GuestTasting {
  id: string;
  productId: string | null;
  itemId: string | null;
  guestName: string | null;
  tastedAt: Date;
  rating: number | null;
  readiness: string | null;
  notes: string | null;
  foodPairing: string | null;
  createdAt: Date;
}
