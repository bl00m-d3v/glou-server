// #1012: what a read-only member may do. Enforced by the API, on every
// authenticated request (auth.middleware.ts), whatever the screen shows.

/**
 * Money, in any answer of the API: a viewer gets `null` in its place. A new
 * money column or response field is added here (tests/viewer.test.ts reads
 * the schema and fails when one is missing).
 */
export const MONEY_KEYS: ReadonlySet<string> = new Set([
  'purchasePrice', 'estimatedValue', 'price', 'unitPrice', 'paidPrice', 'paidCurrency', 'observedPrice', 'seenPriceEur',
  // An exchange rate, not money, and never sent: listed so the schema check stays strict.
  'perEur', 'fromPrice', 'toPrice', 'maxPrice', 'lastSeenPrice',
  'seenPrice', 'seenPriceCurrency', 'seenPriceReadAt', 'amount', 'spent',
  'valuation', 'totalValuation', 'totalPurchasePrice', 'inStockPurchasePrice',
]);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** A member's own account: everything else is the household's, and read-only. */
const OWN_ACCOUNT_PREFIXES = ['/api/auth/', '/api/user/'];

/**
 * Reads refused outright: a file of prices, the budget, and the share links —
 * one of them may let whoever holds it write.
 */
const REFUSED_READS = ['/api/inventory/export.csv', '/api/wishlist/budget-envelopes', '/api/shares'];

/** The path as Express matches it: no query, any case, trailing slash or not. */
function routePath(url: string): string {
  return url.split('?')[0].toLowerCase().replace(/\/+$/, '');
}

export function viewerMayRequest(method: string, url: string): boolean {
  const path = routePath(url);
  if (SAFE_METHODS.has(method)) {
    return !REFUSED_READS.some((refused) => path === refused || path.startsWith(`${refused}/`));
  }
  return OWN_ACCOUNT_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function strip(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      // A history line about a price (`{ field, oldValue, newValue }`) goes whole.
      .filter((entry) => !MONEY_KEYS.has((entry as { field?: string } | null)?.field ?? ''))
      .map(strip);
  }
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [key, MONEY_KEYS.has(key) ? null : strip(inner)]),
  );
}

/** `body` as it would be sent, without its money. */
export function withoutMoney(body: unknown): unknown {
  if (body === undefined) return body;
  return strip(JSON.parse(JSON.stringify(body)));
}
