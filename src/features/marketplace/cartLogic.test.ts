import { describe, expect, it } from 'vitest';
import { lineTotalCents, mapCartError, maxQuantityFor, nextCartQuantity, summarizeCart, type CartLine, type CartLineStatus } from './cartLogic';

const line = (over: Partial<CartLine> & { variantId: string }): CartLine => ({
  productId: 'p', title: 'Tee', size: 'M', color: 'Black', quantity: 2, unitPriceCents: 1000, priceAtAddCents: 1000, stock: 10, imagePath: null,
  organizationId: 'o1', orgName: 'Shop 1', orgSlug: 'shop-1', status: 'ok', ...over,
});

describe('summarizeCart', () => {
  it('an empty cart is not "clean" and has nothing to pay', () => {
    const s = summarizeCart([]);
    expect(s).toMatchObject({ subtotalCents: 0, purchasableCount: 0, attentionCount: 0, isClean: false, groups: [] });
  });
  it('totals use the live price from the database and quantity', () => {
    const s = summarizeCart([line({ variantId: 'a' }), line({ variantId: 'b', quantity: 3, unitPriceCents: 250, priceAtAddCents: 250 })]);
    expect(s.subtotalCents).toBe(2 * 1000 + 3 * 250);
    expect(s.isClean).toBe(true);
  });
  it('a changed price is counted at the NEW price, flagged, and the cart is not clean', () => {
    const s = summarizeCart([line({ variantId: 'a', status: 'price_changed', unitPriceCents: 1200, priceAtAddCents: 1000 })]);
    expect(s.subtotalCents).toBe(2400);
    expect(s.hasPriceChange).toBe(true);
    expect(s.isClean).toBe(false);
    expect(s.attentionCount).toBe(0);
  });
  it('lines that cannot be bought are left out of the total and need attention', () => {
    const bad: CartLineStatus[] = ['insufficient_stock', 'out_of_stock', 'unavailable'];
    const s = summarizeCart([line({ variantId: 'ok' }), ...bad.map((status, i) => line({ variantId: `x${i}`, status }))]);
    expect(s.subtotalCents).toBe(2000);
    expect(s.purchasableCount).toBe(1);
    expect(s.attentionCount).toBe(3);
    expect(s.isClean).toBe(false);
  });
  it('a line without a price is never purchasable, whatever its status says', () => {
    expect(lineTotalCents(line({ variantId: 'a', unitPriceCents: null }))).toBe(null);
  });
  it('groups lines by seller; unavailable items form their own group', () => {
    const s = summarizeCart([
      line({ variantId: 'a' }),
      line({ variantId: 'b', organizationId: 'o2', orgName: 'Shop 2', orgSlug: 'shop-2' }),
      line({ variantId: 'c' }),
      line({ variantId: 'd', organizationId: null, orgName: null, orgSlug: null, status: 'unavailable', unitPriceCents: null }),
    ]);
    expect(s.groups.map((g) => [g.key, g.lines.length])).toEqual([['o1', 2], ['o2', 1], ['unavailable', 1]]);
  });
  it('the quantity limit is the stock, capped at 20, never negative', () => {
    expect(maxQuantityFor(line({ variantId: 'a', stock: 4 }))).toBe(4);
    expect(maxQuantityFor(line({ variantId: 'a', stock: 99 }))).toBe(20);
    expect(maxQuantityFor(line({ variantId: 'a', stock: null }))).toBe(0);
    expect(maxQuantityFor(line({ variantId: 'a', stock: -3 }))).toBe(0);
  });
});

describe('mapCartError', () => {
  it('explains each database error', () => {
    expect(mapCartError({ code: 'MK404', message: 'product_unavailable' })).toContain('no longer available');
    expect(mapCartError({ code: 'MK409', message: 'insufficient_stock' })).toContain('stock');
    expect(mapCartError({ code: 'MK422', message: 'cart_full' })).toContain('50');
    expect(mapCartError({ code: '42501', message: 'not_authenticated' })).toContain('Sign in');
    expect(mapCartError({ message: 'invalid_quantity' })).toContain('between 1 and 20');
  });
  it('anything else gets a generic message that leaks no internals', () => {
    const m = mapCartError({ code: 'XX000', message: 'relation "public.cart_items" does not exist' });
    expect(m).toBe('Could not update your cart. Please try again.');
    expect(mapCartError(null)).toBe('Could not update your cart. Please try again.');
  });
});

describe('nextCartQuantity', () => {
  it('adds to what is already in the cart', () => {
    expect(nextCartQuantity(0, 1)).toEqual({ ok: true, quantity: 1 });
    expect(nextCartQuantity(2, 3)).toEqual({ ok: true, quantity: 5 });
    expect(nextCartQuantity(19, 1)).toEqual({ ok: true, quantity: 20 });
  });
  it('refuses more than 20 and invalid amounts, explaining why', () => {
    const r = nextCartQuantity(18, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('18');
    expect(nextCartQuantity(0, 21).ok).toBe(false);
    expect(nextCartQuantity(0, 0).ok).toBe(false);
    expect(nextCartQuantity(0, 1.5).ok).toBe(false);
    expect(nextCartQuantity(0, -2).ok).toBe(false);
  });
});
