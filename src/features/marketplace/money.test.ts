import { describe, expect, it } from 'vitest';
import { centsToInput, formatPrice, parsePriceInput } from './money';

describe('parsePriceInput', () => {
  it('reads whole and decimal prices into cents, with a dot or a comma', () => {
    expect(parsePriceInput('20')).toEqual({ ok: true, cents: 2000 });
    expect(parsePriceInput('19.99')).toEqual({ ok: true, cents: 1999 });
    expect(parsePriceInput('19,9')).toEqual({ ok: true, cents: 1990 });
    expect(parsePriceInput(' 0.05 ')).toEqual({ ok: true, cents: 5 });
    expect(parsePriceInput('1 299.00')).toEqual({ ok: true, cents: 129900 });
  });
  it('has no floating point drift', () => {
    expect(parsePriceInput('0.29')).toEqual({ ok: true, cents: 29 });
    expect(parsePriceInput('1.15')).toEqual({ ok: true, cents: 115 });
    expect(parsePriceInput('4.35')).toEqual({ ok: true, cents: 435 });
  });
  it('rejects empty, zero, negative, too precise, text, currency signs and absurd amounts', () => {
    for (const bad of ['', '  ', '0', '0.00', '-5', '1.999', 'abc', '$5', '5$', '1e3', '12345678', '5.', '.5']) {
      expect(parsePriceInput(bad).ok).toBe(false);
    }
  });
  it('the largest price equals the database limit', () => {
    expect(parsePriceInput('1000000.00')).toEqual({ ok: true, cents: 100_000_000 });
    expect(parsePriceInput('1000000.01').ok).toBe(false);
  });
});

describe('centsToInput / formatPrice', () => {
  it('round-trips with parsePriceInput', () => {
    for (const cents of [1, 5, 99, 100, 1999, 100000, 100_000_000]) {
      expect(parsePriceInput(centsToInput(cents))).toEqual({ ok: true, cents });
    }
  });
  it('formats with the currency, and falls back for an unknown code', () => {
    expect(formatPrice(1999, 'USD')).toContain('19.99');
    expect(formatPrice(1999, 'not-a-currency')).toBe('19.99 not-a-currency');
    expect(formatPrice(Number.NaN, 'USD')).toBe('');
  });
});
