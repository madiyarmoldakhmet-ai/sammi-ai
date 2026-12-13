import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { formatAssetLabel, isAssetLabel, isUuid, normalizeUserAssetId, parseAssetId, parseBuiltinAssetId, userAssetKey } from './assetId';

const UUID = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c';

describe('built-in ids (Stage 6.1 formats keep working)', () => {
  it('parses part and fabric ids exactly as before', () => {
    expect(parseAssetId('part:pocket/patch')).toEqual({ source: 'builtin', type: 'part', kind: 'pocket', variant: 'patch' });
    expect(parseAssetId('fabric:denim')).toEqual({ source: 'builtin', type: 'fabric', materialId: 'denim' });
  });
  it('now accepts digits, - and _ after a first letter (regex fix), up to 30 characters per segment', () => {
    expect(parseBuiltinAssetId('part:pocket/patch2')).not.toBe(null);
    expect(parseBuiltinAssetId('part:pocket/patch-large')).not.toBe(null);
    expect(parseBuiltinAssetId('fabric:wool_2x2')).not.toBe(null);
    expect(parseBuiltinAssetId(`fabric:a${'b'.repeat(29)}`)).not.toBe(null);
    expect(parseBuiltinAssetId(`fabric:a${'b'.repeat(30)}`)).toBe(null);
  });
  it('still rejects what was rejected before', () => {
    for (const bad of ['', 'part:', 'part:pocket', 'part:pocket/patch/extra', 'PART:pocket/patch', 'part:../etc/passwd', 'fabric:', 'fabric:de nim',
      'javascript:alert(1)', "part:pocket/patch'; drop table", 'x'.repeat(500), 'part:1pocket/patch', 'part:-pocket/patch', 'fabric:_x', 'part:pocket/patch\n', ' part:pocket/patch']) {
      expect(parseBuiltinAssetId(bad)).toBe(null);
      expect(parseAssetId(bad)).toBe(null);
    }
  });
});

describe('user asset ids', () => {
  it('accepts asset:<uuid>, ASSET-<uuid> and a bare uuid, and normalises to lowercase', () => {
    const want = { source: 'user', type: 'image', assetId: UUID };
    expect(parseAssetId(`asset:${UUID}`)).toEqual(want);
    expect(parseAssetId(`ASSET-${UUID.toUpperCase()}`)).toEqual(want);
    expect(parseAssetId(`asset-${UUID}`)).toEqual(want);
    expect(parseAssetId(UUID.toUpperCase())).toEqual(want);
    expect(normalizeUserAssetId(`ASSET:${UUID}`)).toBe(UUID);
  });
  it('rejects short labels, wrong lengths, non-hex, extra text and other prefixes', () => {
    for (const bad of ['ASSET-3F2B8C1E', 'asset:', 'asset:123', `asset:${UUID}x`, `asset: ${UUID}`, `x${UUID}`, `${UUID}\n`, `asset:${UUID.replace('3f2b', 'zzzz')}`,
      `file:${UUID}`, `asset:asset:${UUID}`, `ASSET--${UUID}`, UUID.slice(1), `${UUID}${UUID}`]) {
      expect(parseAssetId(bad)).toBe(null);
    }
  });
  it('non-strings never throw', () => {
    for (const v of [null, undefined, 5, {}, [], true, Symbol.iterator as unknown]) expect(parseAssetId(v)).toBe(null);
  });
  it('agrees with zod .uuid() (what DesignSpec uses for assetId) on every sample', () => {
    const samples = [UUID, UUID.toUpperCase(), '11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff',
      '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6', '3f2b8c1e9a4d4e6b8c7a1d2e3f4a5b6c', '', 'not-a-uuid', '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6g'];
    for (const s of samples) expect(isUuid(s)).toBe(z.string().uuid().safeParse(s).success);
  });
  it('userAssetKey is canonical and round-trips', () => {
    expect(userAssetKey(UUID.toUpperCase())).toBe(`asset:${UUID}`);
    expect(parseAssetId(userAssetKey(UUID))).toEqual({ source: 'user', type: 'image', assetId: UUID });
  });
});

describe('ASSET-prefix label shown in the UI', () => {
  it('is ASSET- plus the first 8 hex digits in uppercase', () => {
    expect(formatAssetLabel(UUID)).toBe('ASSET-3F2B8C1E');
    expect(isAssetLabel(formatAssetLabel(UUID))).toBe(true);
    expect(isAssetLabel('ASSET-3f2b8c1e')).toBe(false);
    expect(isAssetLabel(`ASSET-${UUID}`)).toBe(false);
  });
  it('is stable and differs for different assets', () => {
    expect(formatAssetLabel(UUID)).toBe(formatAssetLabel(UUID.toUpperCase()));
    expect(formatAssetLabel(UUID)).not.toBe(formatAssetLabel('11111111-1111-4111-8111-111111111111'));
  });
  it('is not an id: it cannot be parsed back', () => {
    expect(parseAssetId(formatAssetLabel(UUID))).toBe(null);
  });
});
