import { findKnownRegion, mapLocationOf } from '@shared/map-location';
import { isGone } from '@/lib/products/filters';
import type { Product } from '@/lib/products/types';

// #1007: the cellar as a list to read at a dinner. Cigars are not on a wine list.

export type MenuGrouping = 'category' | 'country' | 'region';

export interface MenuGroup {
  /** A category, an ISO country code or a region name; null: unknown. */
  key: string | null;
  wines: Product[];
}

const CATEGORY_ORDER = ['sparkling', 'wine', 'spirit'];

function groupKey(product: Product, by: MenuGrouping): string | null {
  if (by === 'category') return product.category;
  const location = mapLocationOf(product);
  if (by === 'country') return location ? findKnownRegion(location)?.country ?? null : null;
  return location ? findKnownRegion(location)?.name ?? location : null;
}

/** The wines in stock, grouped, each group and its wines sorted by their shown name; the unknown group last. */
export function menuGroups(products: readonly Product[], by: MenuGrouping, label: (key: string) => string, lang: string): MenuGroup[] {
  const groups = new Map<string | null, Product[]>();
  for (const product of products) {
    if (product.category === 'cigar' || isGone(product)) continue;
    const key = groupKey(product, by);
    groups.set(key, [...(groups.get(key) ?? []), product]);
  }
  const rank = (key: string) => CATEGORY_ORDER.indexOf(key);
  return [...groups]
    .map(([key, wines]) => ({
      key,
      wines: wines.sort((a, b) => a.name.localeCompare(b.name, lang) || (a.vintage ?? 0) - (b.vintage ?? 0)),
    }))
    .sort((a, b) => {
      if (a.key === null || b.key === null) return Number(a.key === null) - Number(b.key === null);
      return by === 'category' ? rank(a.key) - rank(b.key) : label(a.key).localeCompare(label(b.key), lang);
    });
}

/** The lowest and highest value of one bottle in stock (estimate, else purchase price); null when none is known. */
export function bottleValueRange(product: Product): [number, number] | null {
  const values = product.items
    .map((item) => item.estimatedValue ?? item.purchasePrice)
    .filter((value): value is number => value !== null && value !== undefined);
  return values.length > 0 ? [Math.min(...values), Math.max(...values)] : null;
}
