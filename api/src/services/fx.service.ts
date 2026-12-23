import { prisma } from '../lib/prisma';
import { AppError } from '../lib/errors';
import { EXCHANGE_RATE_UNAVAILABLE, PURCHASE_CURRENCIES, REFERENCE_CURRENCY } from '../../../shared/currency';

// #1004: euro reference rates of the European Central Bank, asked only when an
// amount in another currency is written. Only a currency code and a day are sent.

const ECB_URL = 'https://data-api.ecb.europa.eu/service/data/EXR';
const TIMEOUT_MS = 8_000;
/** Days looked back from the asked one: week-ends and bank holidays have no rate. */
const LOOKBACK_DAYS = 10;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The last rate of an ECB CSV answer. */
export function lastRate(csv: string): number | null {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const column = head?.split(',').indexOf('OBS_VALUE') ?? -1;
  if (column < 0) return null;
  const value = Number(lines.at(-1)?.split(',')[column]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

async function fetchRate(currency: string, day: string): Promise<number | null> {
  // The address is built from our own list and from a parsed day, never from the text received.
  const code = PURCHASE_CURRENCIES.find((known) => known === currency);
  if (!code) return null;
  const end = new Date(`${day}T00:00:00.000Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - LOOKBACK_DAYS);
  const url = `${ECB_URL}/D.${code}.EUR.SP00.A?startPeriod=${isoDay(start)}&endPeriod=${isoDay(end)}&format=csvdata`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return response.ok ? lastRate(await response.text()) : null;
  } catch (error) {
    console.warn('[fx] ECB rate not read:', (error as Error).message);
    return null;
  }
}

/** `T` without the currency, with the amount paid; distributes over a union of inputs. */
export type Converted<T> = T extends unknown
  ? Omit<T, 'purchaseCurrency'> & { paidPrice?: number | null; paidCurrency?: string | null }
  : never;

export const fxService = {
  /** Units of `currency` for one euro on `day` (the last one published by then). */
  async rate(currency: string, day: string): Promise<number> {
    if (currency === REFERENCE_CURRENCY) return 1;
    const today = isoDay(new Date());
    const asked = day > today ? today : day;
    const key = { currency_day: { currency, day: new Date(`${asked}T00:00:00.000Z`) } };
    const known = await prisma.exchangeRate.findUnique({ where: key });
    if (known) return Number(known.perEur);
    const perEur = await fetchRate(currency, asked);
    if (perEur === null) throw new AppError(502, EXCHANGE_RATE_UNAVAILABLE);
    // Today's rate is published in the afternoon: not kept, so it is asked again.
    if (asked < today) {
      await prisma.exchangeRate.upsert({ where: key, create: { ...key.currency_day, perEur }, update: {} });
    }
    return perEur;
  },

  async toEuros(amount: number, currency: string, day: string): Promise<number> {
    return Math.round((amount / (await this.rate(currency, day))) * 100) / 100;
  },

  /**
   * A write naming `purchaseCurrency`: `purchasePrice` becomes euros and the
   * amount paid is kept beside it. A write without it is returned as it is.
   */
  async convertPurchase<T extends { purchasePrice?: number | null; purchaseCurrency?: string }>(
    input: T,
    day: string | null | undefined,
  ): Promise<Converted<T>> {
    const { purchaseCurrency, ...rest } = input;
    if (purchaseCurrency === undefined) return rest as Converted<T>;
    if (purchaseCurrency === REFERENCE_CURRENCY || rest.purchasePrice == null) {
      return { ...rest, paidPrice: null, paidCurrency: null } as Converted<T>;
    }
    return {
      ...rest,
      paidPrice: rest.purchasePrice,
      paidCurrency: purchaseCurrency,
      purchasePrice: await this.toEuros(rest.purchasePrice, purchaseCurrency, day ?? isoDay(new Date())),
    } as Converted<T>;
  },

  /** Converts the prices seen in another currency that have no euro value yet. */
  async convertSeenPrices(): Promise<number> {
    const pending = await prisma.product.findMany({
      where: { seenPrice: { not: null }, seenPriceEur: null, seenPriceCurrency: { not: null } },
      select: { id: true, seenPrice: true, seenPriceCurrency: true, seenPriceReadAt: true },
    });
    let converted = 0;
    for (const product of pending) {
      try {
        const eur = await this.toEuros(Number(product.seenPrice), product.seenPriceCurrency!, isoDay(product.seenPriceReadAt ?? new Date()));
        // In SQL: a maintenance pass must not move `updatedAt`.
        await prisma.$executeRaw`UPDATE "products" SET "seenPriceEur" = ${eur} WHERE "id" = ${product.id} AND "seenPrice" = ${product.seenPrice}`;
        converted += 1;
      } catch {
        // No rate (offline, or a currency the ECB does not publish): tried again at the next run.
      }
    }
    return converted;
  },
};
