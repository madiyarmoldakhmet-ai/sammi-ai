import { z } from 'zod';
import { isUuid } from './assetId';

/**
 * User assets (Stage 6.2): types, limits and the pure rules for uploads. No browser or Supabase code here, so every rule
 * can be tested. The database repeats the hard limits (see migration 20261208000000_user_assets.sql); keep both in step.
 */

export type AssetSource = 'builtin' | 'user';

/** SVG is deliberately NOT allowed: it can carry scripts and external references. Only raster formats the browser decodes safely. */
export const ASSET_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AssetMime = (typeof ASSET_MIME_TYPES)[number];

export const ASSET_MAX_BYTES = 2 * 1024 * 1024;
export const ASSET_MAX_DIMENSION = 4096;
export const ASSET_MAX_PER_USER = 200;
export const ASSET_NAME_MAX = 80;

export const ASSET_EXTENSIONS: Record<AssetMime, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
export const isAssetMime = (v: unknown): v is AssetMime => (ASSET_MIME_TYPES as readonly unknown[]).includes(v);

/** What the app knows about an uploaded image (a row of `user_assets`). */
export interface UserAsset {
  /** uuid; this is also the `assetId` stored in DesignSpec elements. */
  id: string;
  name: string;
  mime: AssetMime;
  bytes: number;
  width: number;
  height: number;
  /** Object path inside the private `user-assets` bucket: `<owner uuid>/<asset uuid>.<ext>`. */
  path: string;
  createdAt: string;
}

/** The object path the database requires: `<owner>/<asset>.<ext>`. */
export const assetStoragePath = (ownerId: string, assetId: string, mime: AssetMime): string => `${ownerId}/${assetId}.${ASSET_EXTENSIONS[mime]}`;

/** Detects the real format from the first bytes. The browser-declared type and the file name are never trusted. */
export function sniffMime(head: Uint8Array): AssetMime | null {
  const is = (offset: number, bytes: readonly number[]) => bytes.every((b, i) => head[offset + i] === b);
  if (head.length >= 8 && is(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (head.length >= 3 && is(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (head.length >= 12 && is(0, [0x52, 0x49, 0x46, 0x46]) && is(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}

/** A display name from a file name: no extension, no control characters, single spaces, at most 80 characters. */
export function cleanAssetName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '');
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, ASSET_NAME_MAX).trim();
  return cleaned === '' ? 'Image' : cleaned;
}

/** Validates a new name typed by the user (rename). */
export function validateAssetName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (name === '') return { ok: false, message: 'Give the image a name.' };
  if (name.length > ASSET_NAME_MAX) return { ok: false, message: `Use at most ${ASSET_NAME_MAX} characters.` };
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return { ok: false, message: 'The name contains characters that are not allowed.' };
  return { ok: true, name };
}

export interface UploadInput {
  fileName: string;
  size: number;
  /** First bytes of the file (at least 12). */
  head: Uint8Array;
  /** Decoded pixel size, read by the browser after it successfully decoded the image. */
  width: number;
  height: number;
  /** How many images the user already has. */
  existingCount: number;
}
export type UploadCheck = { ok: true; mime: AssetMime; name: string } | { ok: false; message: string };

const mb = (n: number) => `${Math.round((n / 1024 / 1024) * 10) / 10} MB`;

export function validateUpload(i: UploadInput): UploadCheck {
  if (i.existingCount >= ASSET_MAX_PER_USER) return { ok: false, message: `You can keep at most ${ASSET_MAX_PER_USER} images. Delete some first.` };
  if (!Number.isFinite(i.size) || i.size <= 0) return { ok: false, message: 'This file is empty.' };
  if (i.size > ASSET_MAX_BYTES) return { ok: false, message: `This file is ${mb(i.size)}. The limit is ${mb(ASSET_MAX_BYTES)}.` };
  const mime = sniffMime(i.head);
  if (!mime) {
    const looksSvg = new TextDecoder().decode(i.head.slice(0, 64)).trimStart().startsWith('<');
    return { ok: false, message: looksSvg ? 'SVG files are not supported. Use PNG, JPEG or WebP.' : 'Only PNG, JPEG and WebP images are supported.' };
  }
  if (![i.width, i.height].every((n) => Number.isInteger(n) && n >= 1)) return { ok: false, message: 'This image could not be read.' };
  if (i.width > ASSET_MAX_DIMENSION || i.height > ASSET_MAX_DIMENSION) return { ok: false, message: `The image is ${i.width} × ${i.height}px. The limit is ${ASSET_MAX_DIMENSION} × ${ASSET_MAX_DIMENSION}px.` };
  return { ok: true, mime, name: cleanAssetName(i.fileName) };
}

export const UserAssetRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(ASSET_NAME_MAX),
  mime_type: z.enum(ASSET_MIME_TYPES),
  byte_size: z.number().int().min(1).max(ASSET_MAX_BYTES),
  width: z.number().int().min(1).max(ASSET_MAX_DIMENSION),
  height: z.number().int().min(1).max(ASSET_MAX_DIMENSION),
  storage_path: z.string().min(1).max(200),
  created_at: z.string(),
});

/** Database row -> asset, or null when the row is malformed or its path does not belong to its own id (never trusted blindly). */
export function parseAssetRow(row: unknown): UserAsset | null {
  const r = UserAssetRowSchema.safeParse(row);
  if (!r.success) return null;
  const d = r.data;
  const parts = d.storage_path.split('/');
  const okPath = parts.length === 2 && isUuid(parts[0]) && parts[1] === `${d.id}.${ASSET_EXTENSIONS[d.mime_type]}`;
  if (!okPath) return null;
  return { id: d.id.toLowerCase(), name: d.name, mime: d.mime_type, bytes: d.byte_size, width: d.width, height: d.height, path: d.storage_path, createdAt: d.created_at };
}

/** Fit an image of natural size (iw x ih) inside a box (bw x bh) without distortion, centered. */
export function fitContain(bw: number, bh: number, iw: number, ih: number): { x: number; y: number; w: number; h: number } {
  if (!(bw > 0 && bh > 0 && iw > 0 && ih > 0)) return { x: 0, y: 0, w: Math.max(0, bw), h: Math.max(0, bh) };
  const s = Math.min(bw / iw, bh / ih);
  const w = iw * s, h = ih * s;
  return { x: (bw - w) / 2, y: (bh - h) / 2, w, h };
}
