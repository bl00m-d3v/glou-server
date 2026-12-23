// #1004: purchase currencies. Import only from shared/.

/** The currency every stored amount is in, and totals are shown in. */
export const REFERENCE_CURRENCY = 'EUR';

/** The currencies the European Central Bank publishes a daily reference rate for. */
export const PURCHASE_CURRENCIES = [
  'EUR', 'USD', 'GBP', 'CHF', 'AUD', 'BRL', 'CAD', 'CNY', 'CZK', 'DKK', 'HKD', 'HUF', 'IDR', 'ILS', 'INR',
  'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN', 'RON', 'SEK', 'SGD', 'THB', 'TRY', 'ZAR',
] as const;
export type PurchaseCurrency = (typeof PURCHASE_CURRENCIES)[number];

export const EXCHANGE_RATE_UNAVAILABLE = 'EXCHANGE_RATE_UNAVAILABLE';
