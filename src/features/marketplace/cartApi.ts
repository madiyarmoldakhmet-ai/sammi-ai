import { supabase } from '@/shared/lib/supabase';
import { mapCartError, type CartLine } from './cartLogic';
import { CartRowSchema, parseRows, toCartLine } from './marketplaceSchemas';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

/** The cart with live prices and stock. The browser never supplies a price: it only names a variant and a quantity. */
export async function fetchCart(): Promise<CartLine[]> {
  const { data, error } = await client().rpc('cart_view');
  if (error) {
    console.error('Cart load failed:', error.code, error.message);
    throw new Error('Could not load your cart. Please try again.');
  }
  return parseRows(CartRowSchema, data, 'cart').map(toCartLine);
}

/** quantity 0 removes the line. Throws a readable message when the database refuses (no stock, item gone, cart full). */
export async function setCartItem(variantId: string, quantity: number): Promise<void> {
  const { error } = await client().rpc('cart_set_item', { p_variant: variantId, p_quantity: quantity });
  if (error) {
    console.error('Cart update failed:', error.code, error.message);
    throw new Error(mapCartError(error));
  }
}

export async function acknowledgePrices(): Promise<void> {
  const { error } = await client().rpc('cart_acknowledge_prices');
  if (error) {
    console.error('Accepting prices failed:', error.code, error.message);
    throw new Error('Could not accept the new prices. Please try again.');
  }
}

export async function clearCart(): Promise<void> {
  const { error } = await client().rpc('cart_clear');
  if (error) {
    console.error('Cart clear failed:', error.code, error.message);
    throw new Error('Could not empty your cart. Please try again.');
  }
}

/** Number of different lines in the cart (for the menu). */
export async function fetchCartCount(): Promise<number> {
  const { count, error } = await client().from('cart_items').select('variant_id', { count: 'exact', head: true });
  if (error) {
    console.error('Cart count failed:', error.code, error.message);
    throw new Error('Could not read your cart.');
  }
  return count ?? 0;
}
