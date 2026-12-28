import { describe, expect, it } from 'vitest';
import {
  calculateSammiCommission,
  formatPublicOrderCode,
  indexToPartnerCode,
} from './partnerCodes';

describe('partnerCodes & SAMMI 10% commission calculation', () => {
  it('generates scalable alphabetic partner codes beyond Z (A..Z, AA..AZ, BA..)', () => {
    expect(indexToPartnerCode(0)).toBe('A');
    expect(indexToPartnerCode(1)).toBe('B');
    expect(indexToPartnerCode(25)).toBe('Z');
    expect(indexToPartnerCode(26)).toBe('AA');
    expect(indexToPartnerCode(27)).toBe('AB');
    expect(indexToPartnerCode(51)).toBe('AZ');
    expect(indexToPartnerCode(52)).toBe('BA');
  });

  it('formats public partner order codes cleanly', () => {
    expect(formatPublicOrderCode('A', 864)).toBe('A-864');
    expect(formatPublicOrderCode('ab', 12)).toBe('AB-12');
  });

  it('calculates 10% SAMMI commission and 90% partner net cleanly', () => {
    expect(calculateSammiCommission(50000)).toEqual({
      commissionKzt: 5000,
      partnerNetKzt: 45000,
    });
    expect(calculateSammiCommission(0)).toEqual({
      commissionKzt: 0,
      partnerNetKzt: 0,
    });
  });
});
