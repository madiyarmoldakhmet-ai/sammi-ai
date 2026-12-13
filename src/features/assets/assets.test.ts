import { describe, expect, it } from 'vitest';
import {
  ASSET_MAX_BYTES, ASSET_MAX_DIMENSION, ASSET_MAX_PER_USER, assetStoragePath, cleanAssetName, fitContain, parseAssetRow, sniffMime, validateAssetName, validateUpload,
} from './assets';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const ID = '3f2b8c1e-9a4d-4e6b-8c7a-1d2e3f4a5b6c', OWNER = '00000000-0000-0000-0000-0000000000a1';
const ok = { fileName: 'logo.png', size: 1000, head: PNG, width: 300, height: 200, existingCount: 0 };

describe('format detection', () => {
  it('recognises PNG, JPEG and WebP by content', () => {
    expect(sniffMime(PNG)).toBe('image/png');
    expect(sniffMime(JPG)).toBe('image/jpeg');
    expect(sniffMime(WEBP)).toBe('image/webp');
  });
  it('rejects SVG, GIF, text, empty and truncated data', () => {
    expect(sniffMime(SVG)).toBe(null);
    expect(sniffMime(new TextEncoder().encode('GIF89a......'))).toBe(null);
    expect(sniffMime(new Uint8Array())).toBe(null);
    expect(sniffMime(PNG.slice(0, 7))).toBe(null);
    expect(sniffMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBe(null); // RIFF/WAVE
  });
});

describe('upload validation', () => {
  it('accepts a normal image and decides the type from its content, not its file name', () => {
    expect(validateUpload(ok)).toEqual({ ok: true, mime: 'image/png', name: 'logo' });
    const r = validateUpload({ ...ok, fileName: 'photo.png', head: JPG });
    expect(r.ok && r.mime).toBe('image/jpeg');
  });
  it('rejects too large, empty, wrong format (SVG gets its own message), too many pixels and a full library', () => {
    expect(validateUpload({ ...ok, size: ASSET_MAX_BYTES + 1 }).ok).toBe(false);
    expect(validateUpload({ ...ok, size: ASSET_MAX_BYTES }).ok).toBe(true);
    expect(validateUpload({ ...ok, size: 0 }).ok).toBe(false);
    const svg = validateUpload({ ...ok, fileName: 'x.svg', head: SVG });
    expect(svg.ok === false && svg.message).toContain('SVG');
    expect(validateUpload({ ...ok, head: new TextEncoder().encode('hello world!!') }).ok).toBe(false);
    expect(validateUpload({ ...ok, width: ASSET_MAX_DIMENSION + 1 }).ok).toBe(false);
    expect(validateUpload({ ...ok, height: ASSET_MAX_DIMENSION }).ok).toBe(true);
    expect(validateUpload({ ...ok, width: 0 }).ok).toBe(false);
    expect(validateUpload({ ...ok, width: 1.5 }).ok).toBe(false);
    expect(validateUpload({ ...ok, existingCount: ASSET_MAX_PER_USER }).ok).toBe(false);
    expect(validateUpload({ ...ok, existingCount: ASSET_MAX_PER_USER - 1 }).ok).toBe(true);
  });
});

describe('names', () => {
  it('cleans file names into display names', () => {
    expect(cleanAssetName('C:\\fakepath\\My   Logo.final.PNG')).toBe('My Logo.final');
    expect(cleanAssetName('a/b/summer.jpeg')).toBe('summer');
    expect(cleanAssetName('.png')).toBe('Image');
    expect(cleanAssetName('x\u0000y\u0007z.png')).toBe('x y z');
    expect(cleanAssetName('n'.repeat(200) + '.png').length).toBe(80);
  });
  it('validates a typed name', () => {
    expect(validateAssetName('  My   logo ')).toEqual({ ok: true, name: 'My logo' });
    expect(validateAssetName('   ').ok).toBe(false);
    expect(validateAssetName('x'.repeat(81)).ok).toBe(false);
    expect(validateAssetName('bad\u0001name').ok).toBe(false);
  });
});

describe('rows and paths', () => {
  const row = { id: ID, name: 'Logo', mime_type: 'image/png', byte_size: 1234, width: 300, height: 200, storage_path: `${OWNER}/${ID}.png`, created_at: '2026-12-09T00:00:00Z' };
  it('builds the path the database requires', () => {
    expect(assetStoragePath(OWNER, ID, 'image/jpeg')).toBe(`${OWNER}/${ID}.jpg`);
    expect(assetStoragePath(OWNER, ID, 'image/webp')).toBe(`${OWNER}/${ID}.webp`);
  });
  it('parses a good row', () => {
    expect(parseAssetRow(row)).toEqual({ id: ID, name: 'Logo', mime: 'image/png', bytes: 1234, width: 300, height: 200, path: `${OWNER}/${ID}.png`, createdAt: '2026-12-09T00:00:00Z' });
  });
  it('rejects malformed rows and rows whose path is not their own id', () => {
    for (const bad of [null, {}, { ...row, mime_type: 'image/svg+xml' }, { ...row, id: 'nope' }, { ...row, width: 0 }, { ...row, byte_size: ASSET_MAX_BYTES + 1 },
      { ...row, storage_path: `${OWNER}/other.png` }, { ...row, storage_path: `${ID}.png` }, { ...row, storage_path: `../${OWNER}/${ID}.png` },
      { ...row, storage_path: `${OWNER}/${ID}.jpg` }, { ...row, storage_path: `${OWNER}/x/${ID}.png` }]) {
      expect(parseAssetRow(bad)).toBe(null);
    }
  });
});

describe('fitContain', () => {
  it('keeps the aspect ratio and centers', () => {
    expect(fitContain(200, 100, 100, 100)).toEqual({ x: 50, y: 0, w: 100, h: 100 });
    expect(fitContain(100, 200, 100, 50)).toEqual({ x: 0, y: 75, w: 100, h: 50 });
    const f = fitContain(120, 80, 400, 200);
    expect(f.w / f.h).toBeCloseTo(2, 6);
    expect(f.w <= 120 && f.h <= 80).toBe(true);
  });
  it('never returns NaN for bad sizes', () => {
    for (const a of [[0, 10, 5, 5], [10, 10, 0, 5], [10, 10, 5, 0], [-1, 10, 5, 5], [10, 10, NaN, 5]] as [number, number, number, number][]) {
      const f = fitContain(a[0], a[1], a[2], a[3]);
      expect(Object.values(f).every((n) => Number.isFinite(n))).toBe(true);
    }
  });
});
