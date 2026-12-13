import { describe, expect, it } from 'vitest';
import { CartRowSchema, CategoryRowSchema, FacetsRowSchema, ProductDetailSchema, ProductListRowSchema, parseRows, toCartLine, toCategory } from './marketplaceSchemas';

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('response schemas', () => {
  it('parses a product list row, including total_count that arrives as a string', () => {
    const row = { id: U(1), title: 'T', description: null, price_cents: 1999, category_id: U(2), organization_id: U(3), org_name: 'Shop', org_slug: 'shop', image_path: null, in_stock: true, created_at: '2026-12-01T10:00:00Z', total_count: '7' };
    const r = ProductListRowSchema.parse(row);
    expect(r.total_count).toBe(7);
    expect(ProductListRowSchema.safeParse({ ...row, price_cents: 'free' }).success).toBe(false);
  });
  it('maps categories and facets', () => {
    expect(toCategory(CategoryRowSchema.parse({ id: U(1), parent_id: null, slug: 'tops', name: 'Tops', sort_order: 10 }))).toEqual({ id: U(1), parentId: null, slug: 'tops', name: 'Tops', sortOrder: 10 });
    expect(FacetsRowSchema.parse({ sizes: ['M'], colors: [], min_price: null, max_price: null }).sizes).toEqual(['M']);
  });
  it('parses a product detail with variants, photos and the seller', () => {
    const detail = {
      id: U(1), title: 'T', description: 'D', price_cents: 500, status: 'active', category_id: U(2), organization_id: U(3), created_at: 'x',
      product_variants: [{ id: U(4), sku: null, size: 'M', color: '', stock: 3 }],
      product_images: [{ id: U(5), storage_path: 'a/b/c.jpg', alt: null, sort_order: 0 }],
      organizations: { id: U(3), name: 'Shop', slug: 'shop', org_type: 'store', description: null, website: null, logo_url: null },
    };
    expect(ProductDetailSchema.parse(detail).product_variants[0]?.stock).toBe(3);
    expect(ProductDetailSchema.safeParse({ ...detail, status: 'deleted' }).success).toBe(false);
  });
  it('maps a cart row, turning a missing size/colour into empty strings', () => {
    const row = { variant_id: U(1), product_id: null, title: 'Gone', size: null, color: null, quantity: 2, unit_price_cents: null, price_at_add_cents: 900, stock: null, image_path: null, organization_id: null, org_name: null, org_slug: null, status: 'unavailable' };
    const line = toCartLine(CartRowSchema.parse(row));
    expect(line).toMatchObject({ size: '', color: '', unitPriceCents: null, status: 'unavailable' });
    expect(CartRowSchema.safeParse({ ...row, status: 'weird' }).success).toBe(false);
  });
  it('parseRows turns a malformed response into one clear error', () => {
    let message = '';
    try { parseRows(CategoryRowSchema, [{ id: 1 }], 'category'); } catch (e) { message = (e as Error).message; }
    expect(message).toBe('Received unexpected category data.');
    expect(parseRows(CategoryRowSchema, [], 'category')).toEqual([]);
  });
});
