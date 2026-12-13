/** Prices are whole minor units (cents) everywhere. These helpers are the only place they become text or come from text. */

export const MAX_PRICE_CENTS = 100_000_000; // same limit as products.price_cents in the database

export function formatPrice(cents: number, currency: string): string {
  if (!Number.isFinite(cents)) return '';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export type PriceInput = { ok: true; cents: number } | { ok: false; message: string };

/** "19.99", "19,99" and "20" are accepted; zero, negative numbers, more than 2 decimals and absurd amounts are not. */
export function parsePriceInput(raw: string): PriceInput {
  const t = raw.trim().replace(/\s+/g, '');
  if (t === '') return { ok: false, message: 'Enter a price.' };
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(t);
  if (!m) return { ok: false, message: 'Enter a price like 19.99 (no currency sign, at most 2 decimals).' };
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (cents < 1) return { ok: false, message: 'The price must be greater than zero.' };
  if (cents > MAX_PRICE_CENTS) return { ok: false, message: 'That price is too high.' };
  return { ok: true, cents };
}

/** For an input field: 1999 -> "19.99". */
export function centsToInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}
