import { supabase } from '@/shared/lib/supabase';
import {
  ASSET_MAX_BYTES, ASSET_MAX_PER_USER, assetStoragePath, parseAssetRow, sniffMime, validateAssetName, validateUpload, type AssetMime, type UserAsset,
} from './assets';
import { isUuid } from './assetId';

const BUCKET = 'user-assets';
const COLUMNS = 'id, name, mime_type, byte_size, width, height, storage_path, created_at';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export interface AssetList {
  assets: UserAsset[];
  /** Rows that could not be read (malformed, or a path that does not match the row). */
  unreadable: number;
}

/** The signed-in user's images, newest first (RLS limits the rows to the owner). */
export async function listUserAssets(): Promise<AssetList> {
  const { data, error } = await client().from('user_assets').select(COLUMNS).order('created_at', { ascending: false }).limit(ASSET_MAX_PER_USER);
  if (error) {
    console.error('Asset list failed:', error.code, error.message);
    throw new Error('Could not load your images.');
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const assets = rows.flatMap((r) => {
    const a = parseAssetRow(r);
    return a ? [a] : [];
  });
  return { assets, unreadable: rows.length - assets.length };
}

/** One image by id (for links such as /studio?add=asset:<uuid>). `null` when it does not exist or is not the user's. */
export async function getUserAsset(id: string): Promise<UserAsset | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await client().from('user_assets').select(COLUMNS).eq('id', id.toLowerCase()).maybeSingle();
  if (error) {
    console.error('Asset load failed:', error.code, error.message);
    throw new Error('Could not open this image.');
  }
  return data ? parseAssetRow(data) : null;
}

/** Reads the first bytes and the pixel size the way the browser decodes the file. Rejects when the browser cannot decode it. */
async function inspectFile(file: File): Promise<{ head: Uint8Array; width: number; height: number }> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const mime = sniffMime(head);
  if (!mime) return { head, width: 0, height: 0 }; // validateUpload gives the right message
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file);
      const size = { head, width: bmp.width, height: bmp.height };
      bmp.close();
      return size;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('decode'));
        el.src = url;
      });
      return { head, width: img.naturalWidth, height: img.naturalHeight };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return { head, width: 0, height: 0 };
  }
}

/**
 * Uploads a picture: checks it (size, real format, pixels, quota), stores the file in the user's own folder of the private
 * bucket, then records it. If recording fails the stored file is removed again, so nothing is left behind.
 */
export async function uploadUserAsset(file: File, ownerId: string, existingCount: number): Promise<UserAsset> {
  const { head, width, height } = await inspectFile(file);
  const check = validateUpload({ fileName: file.name, size: file.size, head, width, height, existingCount });
  if (!check.ok) throw new Error(check.message);

  const id = crypto.randomUUID();
  const path = assetStoragePath(ownerId, id, check.mime);
  const sb = client();

  const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: check.mime, upsert: false, cacheControl: '3600' });
  if (up.error) {
    console.error('Asset upload failed:', up.error.message);
    throw new Error('Could not upload the image. Please try again.');
  }
  const { data, error } = await sb.from('user_assets')
    .insert({ id, owner_id: ownerId, name: check.name, mime_type: check.mime, byte_size: file.size, width, height, storage_path: path })
    .select(COLUMNS).single();
  const asset = error || !data ? null : parseAssetRow(data);
  if (!asset) {
    console.error('Asset record failed:', error?.code, error?.message);
    const removed = await sb.storage.from(BUCKET).remove([path]);
    if (removed.error) console.error('Cleanup of an unrecorded upload failed:', removed.error.message);
    throw new Error(error?.code === '42501' ? `You can keep at most ${ASSET_MAX_PER_USER} images. Delete some first.` : 'Could not save the image. Please try again.');
  }
  return asset;
}

export async function renameUserAsset(id: string, rawName: string): Promise<string> {
  const v = validateAssetName(rawName);
  if (!v.ok) throw new Error(v.message);
  const { data, error } = await client().from('user_assets').update({ name: v.name }).eq('id', id).select('id');
  if (error) {
    console.error('Asset rename failed:', error.code, error.message);
    throw new Error('Could not rename the image.');
  }
  if (!Array.isArray(data) || data.length === 0) throw new Error('This image no longer exists.');
  return v.name;
}

/**
 * Deletes the record first, then the file. Designs that still use the image keep their element and show a placeholder.
 * `fileRemoved` is false when the record is gone but the file could not be removed (it stays private to the owner).
 */
export async function deleteUserAsset(asset: Pick<UserAsset, 'id' | 'path'>): Promise<{ fileRemoved: boolean }> {
  const sb = client();
  const { data, error } = await sb.from('user_assets').delete().eq('id', asset.id).select('id');
  if (error) {
    console.error('Asset delete failed:', error.code, error.message);
    throw new Error('Could not delete the image.');
  }
  if (!Array.isArray(data) || data.length === 0) throw new Error('This image no longer exists.');
  const removed = await sb.storage.from(BUCKET).remove([asset.path]);
  if (removed.error) console.error('Asset file removal failed:', removed.error.message);
  return { fileRemoved: !removed.error };
}

const toDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => (typeof r.result === 'string' ? resolve(r.result) : reject(new Error('read')));
    r.onerror = () => reject(new Error('read'));
    r.readAsDataURL(blob);
  });

/**
 * Downloads an image as an embedded data: URL. Data URLs make the picture self-contained: it can be drawn on the Konva
 * canvas without tainting it, and written into an SVG file that needs no network. The content is re-checked here (size and
 * real format) even though it came from the user's own bucket.
 */
export async function loadAssetDataUrl(path: string): Promise<string> {
  const { data, error } = await client().storage.from(BUCKET).download(path);
  if (error || !data) {
    console.error('Asset download failed:', error?.message);
    throw new Error('Could not load the image.');
  }
  if (data.size === 0 || data.size > ASSET_MAX_BYTES) throw new Error('The image has an unexpected size.');
  const mime: AssetMime | null = sniffMime(new Uint8Array(await data.slice(0, 16).arrayBuffer()));
  if (!mime) throw new Error('The image has an unsupported format.');
  return toDataUrl(new Blob([data], { type: mime }));
}
