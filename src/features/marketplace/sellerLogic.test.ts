import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGES, diffVariants, extensionFor, imageStoragePath, mapSellerError, publishBlockers, validateImageFile, validateProductForm, validateShopForm,
  validateVariants, type ExistingVariant,
} from './sellerLogic';

describe('validateProductForm', () => {
  const good = { title: '  Oak Hoodie ', description: ' Warm. ', price: '59,90', categoryId: 'cat' };
  it('accepts a valid form and converts it (trimmed, cents, null for an empty description)', () => {
    expect(validateProductForm(good)).toEqual({ ok: true, value: { title: 'Oak Hoodie', description: 'Warm.', priceCents: 5990, categoryId: 'cat' } });
    const r = validateProductForm({ ...good, description: '   ' });
    expect(r.ok && r.value.description).toBe(null);
  });
  it('reports every problem at once, per field', () => {
    const r = validateProductForm({ title: 'A', description: 'x'.repeat(4001), price: '0', categoryId: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['categoryId', 'description', 'price', 'title']);
  });
  it('the title limit matches the database (2 to 120)', () => {
    expect(validateProductForm({ ...good, title: 'x'.repeat(120) }).ok).toBe(true);
    expect(validateProductForm({ ...good, title: 'x'.repeat(121) }).ok).toBe(false);
  });
});

describe('validateVariants', () => {
  const row = (size: string, color: string, stock: string, sku = '') => ({ size, color, stock, sku });
  it('accepts rows, trims, and turns an empty SKU into null', () => {
    expect(validateVariants([row(' M ', 'Black', '5', ' A1 '), row('', '', '0')])).toEqual({
      ok: true, rows: [{ id: undefined, size: 'M', color: 'Black', stock: 5, sku: 'A1' }, { id: undefined, size: '', color: '', stock: 0, sku: null }],
    });
  });
  it('rejects duplicate size+colour combinations, ignoring case (the database has the same unique rule)', () => {
    const r = validateVariants([row('M', 'Black', '1'), row('m', 'BLACK', '2')]);
    expect(r.ok).toBe(false);
  });
  it('rejects bad stock values', () => {
    for (const bad of ['', '-1', '1.5', 'abc', '100001', '1e3']) expect(validateVariants([row('M', '', bad)]).ok).toBe(false);
    expect(validateVariants([row('M', '', '100000')]).ok).toBe(true);
  });
  it('rejects too many variants and over-long values', () => {
    expect(validateVariants(Array.from({ length: 31 }, (_, i) => row(String(i), '', '1'))).ok).toBe(false);
    expect(validateVariants(Array.from({ length: 30 }, (_, i) => row(String(i), '', '1'))).ok).toBe(true);
    expect(validateVariants([row('x'.repeat(21), '', '1')]).ok).toBe(false);
    expect(validateVariants([row('M', 'c'.repeat(31), '1')]).ok).toBe(false);
    expect(validateVariants([row('M', '', '1', 's'.repeat(41))]).ok).toBe(false);
  });
});

describe('diffVariants', () => {
  const existing: ExistingVariant[] = [
    { id: 'a', size: 'M', color: 'Black', stock: 5, sku: null },
    { id: 'b', size: 'L', color: 'Black', stock: 2, sku: 'X' },
    { id: 'c', size: 'S', color: 'Black', stock: 1, sku: null },
  ];
  it('no change produces no requests', () => {
    expect(diffVariants(existing, existing.map((e) => ({ ...e })))).toEqual({ toInsert: [], toUpdate: [], toDelete: [] });
  });
  it('splits into insert, update and delete', () => {
    const d = diffVariants(existing, [
      { id: 'a', size: 'M', color: 'Black', stock: 9, sku: null }, // stock changed
      { id: 'b', size: 'L', color: 'Black', stock: 2, sku: 'X' }, // unchanged
      { size: 'XL', color: 'Black', stock: 4, sku: null }, // new
    ]);
    expect(d.toUpdate).toEqual([{ id: 'a', size: 'M', color: 'Black', stock: 9, sku: null }]);
    expect(d.toInsert).toEqual([{ size: 'XL', color: 'Black', stock: 4, sku: null }]);
    expect(d.toDelete).toEqual(['c']);
  });
  it('a row with an id that no longer exists is inserted as new, never updated', () => {
    const d = diffVariants(existing, [{ id: 'gone', size: 'Z', color: '', stock: 1, sku: null }]);
    expect(d.toInsert.length).toBe(1);
    expect(d.toUpdate).toEqual([]);
    expect(d.toDelete.sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('images', () => {
  it('accepts PNG/JPEG/WebP up to 3 MB and refuses the rest', () => {
    expect(validateImageFile({ type: 'image/png', size: 1000 }, 0).ok).toBe(true);
    expect(validateImageFile({ type: 'image/jpeg', size: 3 * 1024 * 1024 }, 0).ok).toBe(true);
    expect(validateImageFile({ type: 'image/webp', size: 3 * 1024 * 1024 + 1 }, 0).ok).toBe(false);
    expect(validateImageFile({ type: 'image/gif', size: 10 }, 0).ok).toBe(false);
    expect(validateImageFile({ type: 'image/svg+xml', size: 10 }, 0).ok).toBe(false);
    expect(validateImageFile({ type: 'image/png', size: 0 }, 0).ok).toBe(false);
  });
  it('stops at 8 photos', () => {
    expect(validateImageFile({ type: 'image/png', size: 10 }, MAX_IMAGES - 1).ok).toBe(true);
    expect(validateImageFile({ type: 'image/png', size: 10 }, MAX_IMAGES).ok).toBe(false);
  });
  it('builds exactly the path the storage policy and the database trigger accept', () => {
    const org = '11111111-1111-4111-8111-111111111111';
    const prod = '22222222-2222-4222-8222-222222222222';
    const file = '33333333-3333-4333-8333-333333333333';
    const path = imageStoragePath(org, prod, file, 'image/jpeg');
    expect(path).toBe(`${org}/${prod}/${file}.jpg`);
    // the same regular expression as the storage policy in the migration
    expect(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/.test(path ?? '')).toBe(true);
    expect(imageStoragePath(org, prod, file, 'image/gif')).toBe(null);
    expect(extensionFor('image/png')).toBe('png');
    expect(extensionFor('text/html')).toBe(null);
  });
});

describe('publishBlockers', () => {
  it('lists what is missing, nothing when ready', () => {
    expect(publishBlockers({ variantCount: 0, imageCount: 0 }).length).toBe(2);
    expect(publishBlockers({ variantCount: 1, imageCount: 0 })).toEqual(['Add at least one photo.']);
    expect(publishBlockers({ variantCount: 2, imageCount: 1 })).toEqual([]);
  });
});

describe('validateShopForm', () => {
  it('accepts blanks for the optional fields and trims', () => {
    expect(validateShopForm({ name: ' Oak & Co ', description: '', website: '', contactEmail: '' })).toEqual({
      ok: true, value: { name: 'Oak & Co', description: null, website: null, contactEmail: null },
    });
  });
  it('rejects a short name, a non-http website and a bad email (same rules as the database)', () => {
    const r = validateShopForm({ name: 'A', description: '', website: 'javascript:alert(1)', contactEmail: 'nope' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['contactEmail', 'name', 'website']);
    expect(validateShopForm({ name: 'Oak', description: '', website: 'https://oak.example', contactEmail: 'a@b.co' }).ok).toBe(true);
  });
});

describe('mapSellerError', () => {
  it('explains the publishing and limit errors', () => {
    expect(mapSellerError({ message: 'product_needs_variant' })).toContain('variant');
    expect(mapSellerError({ message: 'product_needs_image' })).toContain('photo');
    expect(mapSellerError({ message: 'product_limit' })).toContain('200');
    expect(mapSellerError({ code: '23505', message: 'duplicate key value' })).toContain('size and colour');
    expect(mapSellerError({ code: '42501', message: 'new row violates row-level security policy' })).toContain('permission');
  });
  it('unknown errors do not leak internals', () => {
    expect(mapSellerError({ code: 'XX000', message: 'relation "x" does not exist' })).toBe('Could not save. Please try again.');
  });
});
