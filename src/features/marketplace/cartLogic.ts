export type CartLineStatus = 'ok' | 'price_changed' | 'insufficient_stock' | 'out_of_stock' | 'unavailable';

/** One cart line as the database reports it (cart_view). Prices and stock are the CURRENT ones; nothing here comes from the browser. */
export interface CartLine {
  variantId: string;
  productId: string | null;
  title: string;
  size: string;
  color: string;
  quantity: number;
  unitPriceCents: number | null;
  priceAtAddCents: number;
  stock: number | null;
  imagePath: string | null;
  organizationId: string | null;
  orgName: string | null;
  orgSlug: string | null;
  status: CartLineStatus;
}

/** Only lines that can really be bought count towards the total. */
export function isPurchasable(line: CartLine): boolean {
  return (line.status === 'ok' || line.status === 'price_changed') && line.unitPriceCents !== null;
}

export function lineTotalCents(line: CartLine): number | null {
  return isPurchasable(line) && line.unitPriceCents !== null ? line.unitPriceCents * line.quantity : null;
}

export interface SellerGroup {
  key: string;
  orgName: string | null;
  orgSlug: string | null;
  lines: CartLine[];
}

export interface CartSummary {
  subtotalCents: number;
  purchasableCount: number;
  /** Lines the buyer must fix (reduce, remove) before the cart is consistent. */
  attentionCount: number;
  hasPriceChange: boolean;
  /** True when every line is purchasable and no price has changed since it was added. */
  isClean: boolean;
  groups: SellerGroup[];
}

export function summarizeCart(lines: readonly CartLine[]): CartSummary {
  let subtotal = 0;
  let purchasable = 0;
  let attention = 0;
  let priceChange = false;
  const groups = new Map<string, SellerGroup>();
  for (const line of lines) {
    const total = lineTotalCents(line);
    if (total !== null) {
      subtotal += total;
      purchasable += 1;
    }
    if (line.status === 'price_changed') priceChange = true;
    if (line.status === 'insufficient_stock' || line.status === 'out_of_stock' || line.status === 'unavailable') attention += 1;
    const key = line.organizationId ?? 'unavailable';
    const group = groups.get(key) ?? { key, orgName: line.orgName, orgSlug: line.orgSlug, lines: [] };
    group.lines.push(line);
    groups.set(key, group);
  }
  return {
    subtotalCents: subtotal,
    purchasableCount: purchasable,
    attentionCount: attention,
    hasPriceChange: priceChange,
    isClean: lines.length > 0 && attention === 0 && !priceChange,
    groups: [...groups.values()],
  };
}

/** Quantity limit for the + button: stock, and the database cap of 20 per line. */
export function maxQuantityFor(line: CartLine): number {
  return Math.max(0, Math.min(20, line.stock ?? 0));
}

export const STATUS_TEXT: Record<CartLineStatus, string> = {
  ok: '',
  price_changed: 'The price has changed since you added this item.',
  insufficient_stock: 'Not enough in stock for this quantity.',
  out_of_stock: 'Out of stock.',
  unavailable: 'This item is no longer available.',
};

/** Turns a database error from the cart functions into something a buyer can act on. */
export function mapCartError(error: { code?: string | undefined; message?: string | undefined } | null | undefined): string {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (/product_unavailable|MK404/.test(text)) return 'This item is no longer available.';
  if (/insufficient_stock|MK409/.test(text)) return 'There is not enough stock for that quantity.';
  if (/cart_full|MK422/.test(text)) return 'Your cart is full (50 different items). Remove something first.';
  if (/not_authenticated|42501/.test(text)) return 'Sign in to use your cart.';
  if (/invalid_quantity|22023/.test(text)) return 'Choose a quantity between 1 and 20.';
  return 'Could not update your cart. Please try again.';
}

/** "Add to cart" adds to what is already there (it does not replace it). The database still enforces stock and the cap of 20. */
export function nextCartQuantity(existing: number, add: number): { ok: true; quantity: number } | { ok: false; message: string } {
  if (!Number.isInteger(add) || add < 1) return { ok: false, message: 'Choose a quantity of at least 1.' };
  const quantity = Math.max(0, existing) + add;
  if (quantity > 20) return { ok: false, message: existing > 0 ? `You already have ${existing} in your cart. You can buy at most 20 of one item.` : 'You can buy at most 20 of one item.' };
  return { ok: true, quantity };
}
