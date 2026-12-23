// #466: account contracts shared by api/ and web/. Import only from shared/.

/** Minimum password length: enforced by the API, shown by every web form (sign-up, change, reset). */
export const PASSWORD_MIN_LENGTH = 12;

/**
 * #640: sign-in, sign-up, 2FA, password-reset and unlock attempts are counted
 * over this window; once over the limit, a member waits at most this long.
 */
export const AUTH_RATE_LIMIT_WINDOW_MINUTES = 15;

/** #640: error code of a 429 from those limiters. */
export const TOO_MANY_REQUESTS_ERROR = 'TOO_MANY_REQUESTS';

/** #640: body of that 429. `retryAfter`: seconds before a new attempt is accepted. */
export interface TooManyRequestsBody {
  error: typeof TOO_MANY_REQUESTS_ERROR;
  retryAfter: number;
}

/** #222/#509: days between a deletion request and the automatic anonymisation of the account. */
export const ACCOUNT_DELETION_GRACE_DAYS = 30;

// Same values as the Prisma enums of the same name (api/prisma/schema.prisma);
// api/tests/contracts/shared-contracts.test.ts fails if they drift apart.
export const THEMES = ['LIGHT', 'DARK', 'SYSTEM'] as const;
export type Theme = (typeof THEMES)[number];
export const LANGUAGES = ['FR', 'EN'] as const;
export type Language = (typeof LANGUAGES)[number];
export const TEMP_UNITS = ['CELSIUS', 'FAHRENHEIT'] as const;
export type TempUnit = (typeof TEMP_UNITS)[number];
export const DATE_FORMATS = ['SYSTEM', 'H24', 'H12'] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/** FEAT-18/38: data a member can include in their GDPR export, in display order. */
export const EXPORT_CATEGORIES = [
  'inventory', 'cellars', 'collections', 'tastings', 'activity',
  'wishlist', 'budget', 'goals', 'counts', 'humidor',
  'sessions', 'devices', 'notifications', 'configHistory',
] as const;
export type ExportCategory = (typeof EXPORT_CATEGORIES)[number];

/** The signed-in member, as GET /api/user/me and every profile update return it. */
export interface PublicUser {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  appName: string | null;
  appSlogan: string | null;
  displayName: string | null;
  theme: Theme;
  language: Language;
  tempUnit: TempUnit;
  accentColor: string;
  dateFormat: DateFormat;
  /** "Mode expert / collectionneur": reveals the advanced sections. */
  expertMode: boolean;
  isAdmin: boolean;
  /** #1012: read-only member, who sees no price. */
  isViewer: boolean;
  createdAt: Date;
  deletionRequestedAt: Date | null;
  /** FEAT-30: a quick-lock PIN is set (its hash never leaves the API). */
  hasPin: boolean;
  autoLockDelayMin: number | null;
  /** FEAT-56: null until the onboarding wizard is completed or skipped. */
  onboardingCompletedAt: Date | null;
  /** #336: set by an administrator's no-SMTP reset; the web blocks the app until the password is changed. */
  mustChangePassword: boolean;
  /** #576: drives the 2FA panel and the trust-this-device prompt. */
  isTwoFactorEnabled: boolean;
  /**
   * #834: the instance's time zone (`TZ`), where "today" is for a purchase
   * day — the API's default when none is sent. Not a member setting.
   */
  instanceTimeZone: string;
}
