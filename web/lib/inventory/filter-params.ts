import type { InventoryOpenedFilter, InventorySortBy } from '@/lib/products/filters';

// #1010: the filters of the list live in the address, so a filtered list can be
// bookmarked, shared and found again with "Back".

export interface UrlFilters {
  searchQuery: string;
  categories: string[];
  cellars: string[];
  collectionId: string | null;
  tags: string[];
  wineColors: string[];
  minValue: string;
  maxValue: string;
  sortBy: InventorySortBy;
  openedFilter: InventoryOpenedFilter;
  showGone: boolean;
  notLocated: boolean;
}

const SORTS: readonly string[] = ['value', 'urgency', 'name'];
const QUICK: readonly string[] = ['opened', 'full', 'alerts'];

type Params = Pick<URLSearchParams, 'get' | 'getAll' | 'toString'>;

export function readFilterParams(params: Params): UrlFilters {
  const category = params.get('category');
  const quick = params.getAll('filter');
  const sort = params.get('sort');
  return {
    searchQuery: params.get('q') ?? '',
    categories: category ? [category] : params.getAll('categories'),
    cellars: params.getAll('cellar'),
    collectionId: params.get('collection'),
    tags: params.getAll('tag'),
    wineColors: params.getAll('color'),
    minValue: params.get('min') ?? '',
    maxValue: params.get('max') ?? '',
    sortBy: sort && SORTS.includes(sort) ? (sort as InventorySortBy) : 'default',
    openedFilter: (quick.find((value) => QUICK.includes(value)) as InventoryOpenedFilter | undefined) ?? 'all',
    showGone: params.get('gone') === '1',
    notLocated: quick.includes('notLocated'),
  };
}

/** The query string for these filters; parameters that are not filters are kept. */
export function writeFilterParams(current: Params, filters: UrlFilters): string {
  const params = new URLSearchParams(current.toString());
  // A single category already named by `?category=` (the navigation's) stays as it is.
  const named = filters.categories.length === 1 && filters.categories[0] === params.get('category');
  for (const key of ['q', 'categories', 'cellar', 'collection', 'tag', 'color', 'min', 'max', 'sort', 'filter', 'gone']) params.delete(key);
  if (!named) {
    params.delete('category');
    for (const value of filters.categories) params.append('categories', value);
  }
  if (filters.searchQuery) params.set('q', filters.searchQuery);
  for (const value of filters.cellars) params.append('cellar', value);
  if (filters.collectionId) params.set('collection', filters.collectionId);
  for (const value of filters.tags) params.append('tag', value);
  for (const value of filters.wineColors) params.append('color', value);
  if (filters.minValue) params.set('min', filters.minValue);
  if (filters.maxValue) params.set('max', filters.maxValue);
  if (filters.sortBy !== 'default') params.set('sort', filters.sortBy);
  if (filters.openedFilter !== 'all') params.append('filter', filters.openedFilter);
  if (filters.notLocated) params.append('filter', 'notLocated');
  if (filters.showGone) params.set('gone', '1');
  return params.toString();
}
