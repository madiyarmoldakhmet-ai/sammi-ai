import { describe, expect, it } from 'vitest';
import { buildTree, categoryAndDescendantIds, categoryPath, findBySlug, type Category } from './categories';

const c = (id: string, parentId: string | null, slug: string, name: string, sortOrder = 0): Category => ({ id, parentId, slug, name, sortOrder });
const all = [c('1', null, 'tops', 'Tops', 10), c('2', null, 'bottoms', 'Bottoms', 20), c('3', '1', 'shirts', 'Shirts', 20), c('4', '1', 't-shirts', 'T-shirts', 10), c('5', '2', 'jeans', 'Jeans')];

describe('categories', () => {
  it('builds a two-level tree sorted by sort order', () => {
    const tree = buildTree([...all].reverse());
    expect(tree.map((t) => t.slug)).toEqual(['tops', 'bottoms']);
    expect(tree[0]?.children.map((x) => x.slug)).toEqual(['t-shirts', 'shirts']);
    expect(tree[1]?.children.map((x) => x.slug)).toEqual(['jeans']);
  });
  it('a parent includes its children, a child only itself', () => {
    expect(categoryAndDescendantIds(all, '1').sort()).toEqual(['1', '3', '4']);
    expect(categoryAndDescendantIds(all, '3')).toEqual(['3']);
  });
  it('finds by slug and builds a breadcrumb', () => {
    expect(findBySlug(all, 'jeans')?.id).toBe('5');
    expect(findBySlug(all, 'nope')).toBe(null);
    expect(findBySlug(all, null)).toBe(null);
    expect(categoryPath(all, '3').map((x) => x.slug)).toEqual(['tops', 'shirts']);
    expect(categoryPath(all, '1').map((x) => x.slug)).toEqual(['tops']);
    expect(categoryPath(all, 'zzz')).toEqual([]);
  });
});
