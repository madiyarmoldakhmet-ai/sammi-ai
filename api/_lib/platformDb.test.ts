import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  normalizeContact,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './platformDb';

describe('platformDb auth & contact helpers', () => {
  it('normalizes emails and Kazakhstan phone numbers consistently', () => {
    expect(normalizeContact('  Symbat11.05@iCloud.com ')).toBe('symbat11.05@icloud.com');
    expect(normalizeContact('8 (701) 555-12-34')).toBe('+77015551234');
    expect(normalizeContact('+7 701 555 12 34')).toBe('+77015551234');
    expect(normalizeContact('77015551234')).toBe('+77015551234');
  });

  it('hashes and verifies passwords with unique random salts', () => {
    const h1 = hashPassword('MySecret123!');
    const h2 = hashPassword('MySecret123!');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('MySecret123!', h1)).toBe(true);
    expect(verifyPassword('WrongPass999', h1)).toBe(false);
    expect(verifyPassword('MySecret123!', 'invalid-hash')).toBe(false);
  });

  it('signs and verifies HMAC-SHA256 session tokens and rejects tampered tokens', () => {
    const token = signSessionToken('usr-123', '8 (777) 111-22-33');
    const verified = verifySessionToken(`Bearer ${token}`);
    expect(verified).not.toBeNull();
    expect(verified?.uid).toBe('usr-123');
    expect(verified?.contact).toBe('+77771112233');

    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(verifySessionToken(tampered)).toBeNull();
    expect(verifySessionToken(null)).toBeNull();
  });
});
