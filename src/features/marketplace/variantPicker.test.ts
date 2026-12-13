import { describe, expect, it } from 'vitest';
import { compareSizes, defaultSelection, isOptionAvailable, maxPurchasable, optionLists, pickVariant, stockLabel, type VariantLite } from './variantPicker';

const v = (id: string, size: string, color: string, stock: number): VariantLite => ({ id, size, color, stock });
const variants = [v('1', 'M', 'Black', 3), v('2', 'L', 'Black', 0), v('3', 'M', 'White', 0), v('4', 'S', 'Black', 9), v('5', 'XL', 'White', 2)];

describe('variantPicker', () => {
  it('orders sizes naturally and keeps colours in order of appearance', () => {
    expect(optionLists(variants)).toEqual({ sizes: ['S', 'M', 'L', 'XL'], colors: ['Black', 'White'] });
    expect(['42', '38', '40'].sort(compareSizes)).toEqual(['38', '40', '42']);
    expect(['L', 'XS', 'one', 'M'].sort(compareSizes)).toEqual(['XS', 'M', 'L', 'one']);
  });
  it('a product without size or colour has empty option lists', () => {
    expect(optionLists([v('1', '', '', 4)])).toEqual({ sizes: [], colors: [] });
    expect(pickVariant([v('1', '', '', 4)], '', '')?.id).toBe('1');
  });
  it('finds the exact variant, or none', () => {
    expect(pickVariant(variants, 'M', 'White')?.id).toBe('3');
    expect(pickVariant(variants, 'S', 'White')).toBe(null);
  });
  it('an option is available only if something in stock matches the other choice', () => {
    expect(isOptionAvailable(variants, 'size', 'L', null)).toBe(false);
    expect(isOptionAvailable(variants, 'size', 'M', null)).toBe(true);
    expect(isOptionAvailable(variants, 'size', 'M', 'White')).toBe(false);
    expect(isOptionAvailable(variants, 'color', 'White', null)).toBe(true);
    expect(isOptionAvailable(variants, 'color', 'White', 'S')).toBe(false);
  });
  it('opens on something that can be bought', () => {
    expect(defaultSelection(variants)).toEqual({ size: 'M', color: 'Black' });
    expect(defaultSelection([v('1', 'L', 'Red', 0)])).toEqual({ size: 'L', color: 'Red' });
    expect(defaultSelection([])).toEqual({ size: '', color: '' });
  });
  it('stock labels and the purchase limit', () => {
    expect(stockLabel(0).kind).toBe('out');
    expect(stockLabel(-2).kind).toBe('out');
    expect(stockLabel(3)).toEqual({ kind: 'low', text: 'Only 3 left' });
    expect(stockLabel(5).kind).toBe('low');
    expect(stockLabel(6).kind).toBe('in');
    expect(maxPurchasable(0)).toBe(0);
    expect(maxPurchasable(7)).toBe(7);
    expect(maxPurchasable(500)).toBe(20);
  });
});
