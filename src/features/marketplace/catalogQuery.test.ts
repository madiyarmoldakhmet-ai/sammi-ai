import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, PAGE_SIZE, hasActiveFilters, pageCount, parseFilters, serializeFilters, toSearchArgs } from './catalogQuery';
import type { Category } from './categories';

const cats: Category[] = [
  { id: 'top', parentId: null, slug: 'tops', name: 'Tops', sortOrder: 1 },
  { id: 'tee', parentId: 'top', slug: 't-shirts', name: 'T-shirts', sortOrder: 1 },
];
const parse = (qs: string) => parseFilters(new URLSearchParams(qs));

describe('parseFilters', () => {
  it('an empty URL gives the defaults', () => {
    expect(parse('')).toEqual(DEFAULT_FILTERS);
    expect(hasActiveFilters(parse(''))).toBe(false);
  });
  it('reads every filter', () => {
    const f = parse('q=hoodie&category=tops&min=10&max=49.50&size=M&size=L&color=Black&stock=1&sort=price_desc&page=3');
    expect(f).toEqual({ q: 'hoodie', category: 'tops', minPriceCents: 1000, maxPriceCents: 4950, sizes: ['M', 'L'], colors: ['Black'], inStock: true, sort: 'price_desc', page: 3 });
    expect(hasActiveFilters(f)).toBe(true);
  });
  it('malformed values fall back instead of breaking the page', () => {
    const f = parse('sort=DROP&page=-4&min=abc&max=-1&category=Bad%20Slug&stock=yes');
    expect(f.sort).toBe('newest');
    expect(f.page).toBe(1);
    expect(f.minPriceCents).toBe(null);
    expect(f.maxPriceCents).toBe(null);
    expect(f.category).toBe(null);
    expect(f.inStock).toBe(false);
    expect(parse('page=1.5').page).toBe(1);
    expect(parse('page=99999').page).toBe(500);
  });
  it('swaps a reversed price range, trims and de-duplicates lists, and caps lengths', () => {
    const f = parse('min=50&max=10&size=M&size=%20M%20&size=&q=' + 'x'.repeat(300));
    expect([f.minPriceCents, f.maxPriceCents]).toEqual([1000, 5000]);
    expect(f.sizes).toEqual(['M']);
    expect(f.q.length).toBe(100);
    const many = new URLSearchParams();
    for (let i = 0; i < 25; i++) many.append('color', `c${i}`);
    expect(parseFilters(many).colors.length).toBe(10);
    expect(parse(`size=${'y'.repeat(31)}`).sizes).toEqual([]);
  });
});

describe('serializeFilters', () => {
  it('writes only what differs from the defaults', () => {
    expect(serializeFilters(DEFAULT_FILTERS).toString()).toBe('');
    expect(serializeFilters({ ...DEFAULT_FILTERS, page: 2, sort: 'price_asc' }).toString()).toBe('sort=price_asc&page=2');
  });
  it('round-trips', () => {
    const f = { q: 'a b', category: 'tops', minPriceCents: 1999, maxPriceCents: 5000, sizes: ['S', 'M'], colors: ['Red'], inStock: true, sort: 'price_asc' as const, page: 4 };
    expect(parseFilters(serializeFilters(f))).toEqual(f);
  });
});

describe('toSearchArgs', () => {
  it('turns a category slug into the category and its children', () => {
    expect(toSearchArgs({ ...DEFAULT_FILTERS, category: 'tops' }, cats).p_categories).toEqual(['top', 'tee']);
    expect(toSearchArgs({ ...DEFAULT_FILTERS, category: 't-shirts' }, cats).p_categories).toEqual(['tee']);
  });
  it('an unknown category matches nothing rather than everything', () => {
    expect(toSearchArgs({ ...DEFAULT_FILTERS, category: 'gone' }, cats).p_categories).toEqual([]);
  });
  it('no filters means null arguments (no restriction), page size and offset', () => {
    const a = toSearchArgs(DEFAULT_FILTERS, cats);
    expect(a).toEqual({ p_query: null, p_categories: null, p_min_price: null, p_max_price: null, p_sizes: null, p_colors: null, p_in_stock: false, p_org: null, p_sort: 'newest', p_limit: PAGE_SIZE, p_offset: 0 });
    expect(toSearchArgs({ ...DEFAULT_FILTERS, page: 3 }, cats, 'org1')).toMatchObject({ p_offset: 2 * PAGE_SIZE, p_org: 'org1' });
  });
  it('page count is at least one', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(PAGE_SIZE)).toBe(1);
    expect(pageCount(PAGE_SIZE + 1)).toBe(2);
  });
});
