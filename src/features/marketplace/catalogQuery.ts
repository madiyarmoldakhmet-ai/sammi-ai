import { categoryAndDescendantIds, findBySlug, type Category } from './categories';
import { parsePriceInput, centsToInput } from './money';

export const PAGE_SIZE = 24;
export const SORT_KEYS = ['newest', 'price_asc', 'price_desc'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const SORT_LABELS: Record<SortKey, string> = { newest: 'Newest', price_asc: 'Price: low to high', price_desc: 'Price: high to low' };

const MAX_LIST = 10;
const MAX_OPTION_LENGTH = 30;
const MAX_QUERY_LENGTH = 100;
const MAX_PAGE = 500;

/** Everything the catalog page can filter by. It lives in the URL, so a filtered view can be shared and survives a reload. */
export interface CatalogFilters {
  q: string;
  /** category slug */
  category: string | null;
  minPriceCents: number | null;
  maxPriceCents: number | null;
  sizes: string[];
  colors: string[];
  inStock: boolean;
  sort: SortKey;
  page: number;
}

export const DEFAULT_FILTERS: CatalogFilters = {
  q: '', category: null, minPriceCents: null, maxPriceCents: null, sizes: [], colors: [], inStock: false, sort: 'newest', page: 1,
};

function cleanList(values: string[]): string[] {
  const out: string[] = [];
  for (const v of values) {
    const t = v.trim();
    if (t !== '' && t.length <= MAX_OPTION_LENGTH && !out.includes(t)) out.push(t);
    if (out.length >= MAX_LIST) break;
  }
  return out;
}

function priceParam(raw: string | null): number | null {
  if (raw === null) return null;
  const p = parsePriceInput(raw);
  return p.ok ? p.cents : null;
}

/** Reads filters from a URL. Anything unknown or malformed falls back to the default, so a hand-edited URL cannot break the page. */
export function parseFilters(params: URLSearchParams): CatalogFilters {
  const sortRaw = params.get('sort');
  const sort = (SORT_KEYS as readonly string[]).includes(sortRaw ?? '') ? (sortRaw as SortKey) : 'newest';
  const pageRaw = Number(params.get('page'));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, MAX_PAGE) : 1;
  const category = params.get('category');
  let min = priceParam(params.get('min'));
  let max = priceParam(params.get('max'));
  if (min !== null && max !== null && min > max) [min, max] = [max, min];
  return {
    q: (params.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH),
    category: category !== null && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(category) ? category : null,
    minPriceCents: min,
    maxPriceCents: max,
    sizes: cleanList(params.getAll('size')),
    colors: cleanList(params.getAll('color')),
    inStock: params.get('stock') === '1',
    sort,
    page,
  };
}

/** Writes only what differs from the defaults, so the URL stays short. */
export function serializeFilters(f: CatalogFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q !== '') p.set('q', f.q);
  if (f.category !== null) p.set('category', f.category);
  if (f.minPriceCents !== null) p.set('min', centsToInput(f.minPriceCents));
  if (f.maxPriceCents !== null) p.set('max', centsToInput(f.maxPriceCents));
  for (const s of f.sizes) p.append('size', s);
  for (const c of f.colors) p.append('color', c);
  if (f.inStock) p.set('stock', '1');
  if (f.sort !== 'newest') p.set('sort', f.sort);
  if (f.page > 1) p.set('page', String(f.page));
  return p;
}

export function hasActiveFilters(f: CatalogFilters): boolean {
  return f.q !== '' || f.category !== null || f.minPriceCents !== null || f.maxPriceCents !== null || f.sizes.length > 0 || f.colors.length > 0 || f.inStock;
}

/** Arguments of the database function `marketplace_products`. A category that no longer exists matches nothing (an empty list). */
export interface SearchArgs {
  p_query: string | null;
  p_categories: string[] | null;
  p_min_price: number | null;
  p_max_price: number | null;
  p_sizes: string[] | null;
  p_colors: string[] | null;
  p_in_stock: boolean;
  p_org: string | null;
  p_sort: SortKey;
  p_limit: number;
  p_offset: number;
}

export function toSearchArgs(f: CatalogFilters, categories: readonly Category[], orgId: string | null = null): SearchArgs {
  let ids: string[] | null = null;
  if (f.category !== null) {
    const cat = findBySlug(categories, f.category);
    ids = cat ? categoryAndDescendantIds(categories, cat.id) : [];
  }
  return {
    p_query: f.q === '' ? null : f.q,
    p_categories: ids,
    p_min_price: f.minPriceCents,
    p_max_price: f.maxPriceCents,
    p_sizes: f.sizes.length > 0 ? f.sizes : null,
    p_colors: f.colors.length > 0 ? f.colors : null,
    p_in_stock: f.inStock,
    p_org: orgId,
    p_sort: f.sort,
    p_limit: PAGE_SIZE,
    p_offset: (f.page - 1) * PAGE_SIZE,
  };
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}
