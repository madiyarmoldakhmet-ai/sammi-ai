import { z } from 'zod';
import { supabase } from '@/shared/lib/supabase';
import { PRODUCT_BUCKET } from './marketplaceApi';
import { parseRows } from './marketplaceSchemas';
import {
  imageStoragePath, mapSellerError, validateImageFile, type ProductValue, type VariantDiff,
} from './sellerLogic';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function fail(what: string, error: { code?: string | undefined; message?: string | undefined }): never {
  console.error(`${what} failed:`, error.code, error.message);
  throw new Error(mapSellerError(error));
}

const ShopProductRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  price_cents: z.number().int(),
  status: z.enum(['draft', 'active', 'archived']),
  category_id: z.string().uuid(),
  created_at: z.string(),
  product_variants: z.array(z.object({ id: z.string().uuid(), stock: z.number().int() })),
  product_images: z.array(z.object({ storage_path: z.string(), sort_order: z.number().int() })),
});

export interface ShopProduct {
  id: string;
  title: string;
  priceCents: number;
  status: 'draft' | 'active' | 'archived';
  variantCount: number;
  stockTotal: number;
  thumbPath: string | null;
}

/** Every product of one shop, drafts included (a shop's members may see them; nobody else can). */
export async function listShopProducts(orgId: string): Promise<ShopProduct[]> {
  const { data, error } = await client()
    .from('products')
    .select('id, title, price_cents, status, category_id, created_at, product_variants(id, stock), product_images(storage_path, sort_order)')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('Shop products failed:', error.code, error.message);
    throw new Error('Could not load your products.');
  }
  return parseRows(ShopProductRowSchema, data, 'product').map((p) => ({
    id: p.id,
    title: p.title,
    priceCents: p.price_cents,
    status: p.status,
    variantCount: p.product_variants.length,
    stockTotal: p.product_variants.reduce((sum, v) => sum + v.stock, 0),
    thumbPath: [...p.product_images].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path ?? null,
  }));
}

/** New products start as drafts: variants and photos need the product's id, and publishing requires both. */
export async function createDraftProduct(orgId: string, value: ProductValue): Promise<string> {
  const { data, error } = await client()
    .from('products')
    .insert({ organization_id: orgId, category_id: value.categoryId, title: value.title, description: value.description, price_cents: value.priceCents, status: 'draft' })
    .select('id')
    .single();
  if (error) fail('Product create', error);
  const parsed = z.object({ id: z.string().uuid() }).safeParse(data);
  if (!parsed.success) throw new Error('Could not save. Please try again.');
  return parsed.data.id;
}

export async function updateProduct(id: string, value: ProductValue): Promise<void> {
  const { data, error } = await client()
    .from('products')
    .update({ category_id: value.categoryId, title: value.title, description: value.description, price_cents: value.priceCents })
    .eq('id', id)
    .select('id');
  if (error) fail('Product update', error);
  if (!Array.isArray(data) || data.length === 0) throw new Error('This product no longer exists or is not yours.');
}

export async function setProductStatus(id: string, status: 'draft' | 'active' | 'archived'): Promise<void> {
  const { data, error } = await client().from('products').update({ status }).eq('id', id).select('id');
  if (error) fail('Product status', error);
  if (!Array.isArray(data) || data.length === 0) throw new Error('This product no longer exists or is not yours.');
}

/** Deletes the product (variants and photo records go with it), then tries to remove the photo files. Cart lines of buyers stay and show "no longer available". */
export async function deleteProduct(id: string, imagePaths: readonly string[]): Promise<void> {
  const db = client();
  const { error } = await db.from('products').delete().eq('id', id);
  if (error) fail('Product delete', error);
  if (imagePaths.length > 0) {
    const removed = await db.storage.from(PRODUCT_BUCKET).remove([...imagePaths]);
    if (removed.error) console.error('Photo cleanup failed:', removed.error.message); // the product is gone; leftover files are harmless
  }
}

export async function saveVariants(productId: string, diff: VariantDiff): Promise<void> {
  const db = client();
  if (diff.toDelete.length > 0) {
    const { error } = await db.from('product_variants').delete().in('id', diff.toDelete);
    if (error) fail('Variant delete', error);
  }
  for (const v of diff.toUpdate) {
    const { error } = await db.from('product_variants').update({ size: v.size, color: v.color, stock: v.stock, sku: v.sku }).eq('id', v.id);
    if (error) fail('Variant update', error);
  }
  if (diff.toInsert.length > 0) {
    const { error } = await db
      .from('product_variants')
      .insert(diff.toInsert.map((v) => ({ product_id: productId, size: v.size, color: v.color, stock: v.stock, sku: v.sku })));
    if (error) fail('Variant insert', error);
  }
}

export async function uploadProductImage(orgId: string, productId: string, file: File, existingCount: number): Promise<void> {
  const check = validateImageFile(file, existingCount);
  if (!check.ok) throw new Error(check.message);
  const path = imageStoragePath(orgId, productId, crypto.randomUUID(), file.type);
  if (path === null) throw new Error('Use a PNG, JPEG or WebP image.');
  const db = client();
  const up = await db.storage.from(PRODUCT_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) {
    console.error('Photo upload failed:', up.error.message);
    throw new Error('The photo could not be uploaded. Check the file and try again.');
  }
  const { error } = await db.from('product_images').insert({ product_id: productId, storage_path: path, alt: null, sort_order: existingCount });
  if (error) {
    await db.storage.from(PRODUCT_BUCKET).remove([path]); // do not leave an unrecorded file behind
    fail('Photo record', error);
  }
}

export async function removeProductImage(imageId: string, path: string): Promise<void> {
  const db = client();
  const { error } = await db.from('product_images').delete().eq('id', imageId);
  if (error) fail('Photo delete', error);
  const removed = await db.storage.from(PRODUCT_BUCKET).remove([path]);
  if (removed.error) console.error('Photo file cleanup failed:', removed.error.message);
}

export async function updateShopProfile(orgId: string, value: { name: string; description: string | null; website: string | null; contactEmail: string | null }): Promise<void> {
  const { data, error } = await client()
    .from('organizations')
    .update({ name: value.name, description: value.description, website: value.website, contact_email: value.contactEmail })
    .eq('id', orgId)
    .select('id');
  if (error) fail('Shop update', error);
  if (!Array.isArray(data) || data.length === 0) throw new Error('You do not have permission to edit this shop.');
}

const ShopProfileSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  website: z.string().nullable(),
  contact_email: z.string().nullable(),
});
export type ShopProfile = z.infer<typeof ShopProfileSchema>;

/** The shop's own profile, including the contact email (shown to its members only; the public page never reads it). */
export async function fetchShopProfile(orgId: string): Promise<ShopProfile | null> {
  const { data, error } = await client().from('organizations').select('id, name, slug, description, website, contact_email').eq('id', orgId).maybeSingle();
  if (error) {
    console.error('Shop profile failed:', error.code, error.message);
    throw new Error('Could not load the shop profile.');
  }
  if (!data) return null;
  const parsed = ShopProfileSchema.safeParse(data);
  if (!parsed.success) throw new Error('Received unexpected shop data.');
  return parsed.data;
}
