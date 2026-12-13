/** Choosing size and colour on the product page. Pure, so the rules are tested. A product with no size (or no colour) uses ''. */

export interface VariantLite {
  id: string;
  size: string;
  color: string;
  stock: number;
}

const SIZE_ORDER = ['xxs', 'xs', 's', 'm', 'l', 'xl', 'xxl', '3xl'];

function sizeRank(size: string): number {
  const i = SIZE_ORDER.indexOf(size.toLowerCase());
  return i === -1 ? SIZE_ORDER.length : i;
}

/** Known letter sizes in their natural order, numbers ascending, everything else alphabetical. */
export function compareSizes(a: string, b: string): number {
  const ra = sizeRank(a);
  const rb = sizeRank(b);
  if (ra !== rb) return ra - rb;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.localeCompare(b);
}

export function optionLists(variants: readonly VariantLite[]): { sizes: string[]; colors: string[] } {
  const sizes = [...new Set(variants.map((v) => v.size).filter((s) => s !== ''))].sort(compareSizes);
  const colors: string[] = [];
  for (const v of variants) if (v.color !== '' && !colors.includes(v.color)) colors.push(v.color);
  return { sizes, colors };
}

export function pickVariant(variants: readonly VariantLite[], size: string, color: string): VariantLite | null {
  return variants.find((v) => v.size === size && v.color === color) ?? null;
}

/** Can this option be bought together with what is already chosen on the other axis? */
export function isOptionAvailable(variants: readonly VariantLite[], axis: 'size' | 'color', value: string, otherValue: string | null): boolean {
  return variants.some((v) => v[axis] === value && v.stock > 0 && (otherValue === null || v[axis === 'size' ? 'color' : 'size'] === otherValue));
}

/** First variant that is in stock (else the first one), so the page opens on something that can be bought. */
export function defaultSelection(variants: readonly VariantLite[]): { size: string; color: string } {
  const first = variants.find((v) => v.stock > 0) ?? variants[0];
  return first ? { size: first.size, color: first.color } : { size: '', color: '' };
}

export const LOW_STOCK_AT = 5;

export function stockLabel(stock: number): { kind: 'out' | 'low' | 'in'; text: string } {
  if (stock <= 0) return { kind: 'out', text: 'Out of stock' };
  if (stock <= LOW_STOCK_AT) return { kind: 'low', text: `Only ${stock} left` };
  return { kind: 'in', text: 'In stock' };
}

/** Largest quantity the buyer may pick (the database limits a cart line to 20). */
export function maxPurchasable(stock: number): number {
  return Math.max(0, Math.min(20, stock));
}
