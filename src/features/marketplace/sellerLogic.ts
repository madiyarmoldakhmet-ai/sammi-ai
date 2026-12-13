import { parsePriceInput } from './money';

/** Rules for what a seller may enter. The database repeats every limit (checks, triggers), so these only give early, readable messages. */

export const TITLE_MIN = 2;
export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 4000;
export const MAX_VARIANTS = 30;
export const MAX_IMAGES = 8;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export interface ProductForm {
  title: string;
  description: string;
  /** What the seller typed, e.g. "19.99". */
  price: string;
  categoryId: string;
}

export interface ProductValue {
  title: string;
  description: string | null;
  priceCents: number;
  categoryId: string;
}

export type ProductFormCheck = { ok: true; value: ProductValue } | { ok: false; errors: Partial<Record<keyof ProductForm, string>> };

export function validateProductForm(form: ProductForm): ProductFormCheck {
  const errors: Partial<Record<keyof ProductForm, string>> = {};
  const title = form.title.trim();
  if (title.length < TITLE_MIN) errors.title = `Enter a name of at least ${TITLE_MIN} characters.`;
  else if (title.length > TITLE_MAX) errors.title = `Use at most ${TITLE_MAX} characters.`;
  const description = form.description.trim();
  if (description.length > DESCRIPTION_MAX) errors.description = `Use at most ${DESCRIPTION_MAX} characters.`;
  const price = parsePriceInput(form.price);
  if (!price.ok) errors.price = price.message;
  if (form.categoryId === '') errors.categoryId = 'Choose a category.';
  if (Object.keys(errors).length > 0 || !price.ok) return { ok: false, errors };
  return { ok: true, value: { title, description: description === '' ? null : description, priceCents: price.cents, categoryId: form.categoryId } };
}

// ---------- variants ----------

/** A row in the variants editor (what is typed). `id` is set for rows that already exist. */
export interface VariantDraft {
  id?: string | undefined;
  size: string;
  color: string;
  stock: string;
  sku: string;
}

export interface VariantValue {
  id?: string | undefined;
  size: string;
  color: string;
  stock: number;
  sku: string | null;
}

export type VariantsCheck = { ok: true; rows: VariantValue[] } | { ok: false; message: string };

export function validateVariants(drafts: readonly VariantDraft[]): VariantsCheck {
  if (drafts.length > MAX_VARIANTS) return { ok: false, message: `A product can have at most ${MAX_VARIANTS} variants.` };
  const rows: VariantValue[] = [];
  const seen = new Set<string>();
  for (const [i, d] of drafts.entries()) {
    const n = i + 1;
    const size = d.size.trim();
    const color = d.color.trim();
    const sku = d.sku.trim();
    if (size.length > 20) return { ok: false, message: `Variant ${n}: size is too long (at most 20 characters).` };
    if (color.length > 30) return { ok: false, message: `Variant ${n}: colour is too long (at most 30 characters).` };
    if (sku.length > 40) return { ok: false, message: `Variant ${n}: SKU is too long (at most 40 characters).` };
    const stockText = d.stock.trim();
    if (!/^\d{1,6}$/.test(stockText)) return { ok: false, message: `Variant ${n}: stock must be a whole number from 0 to 100000.` };
    const stock = Number(stockText);
    if (stock > 100000) return { ok: false, message: `Variant ${n}: stock must be a whole number from 0 to 100000.` };
    const key = `${size.toLowerCase()}|${color.toLowerCase()}`;
    if (seen.has(key)) return { ok: false, message: `Variant ${n} repeats another size and colour combination.` };
    seen.add(key);
    rows.push({ id: d.id, size, color, stock, sku: sku === '' ? null : sku });
  }
  return { ok: true, rows };
}

export interface ExistingVariant { id: string; size: string; color: string; stock: number; sku: string | null }

export interface VariantDiff {
  toInsert: VariantValue[];
  toUpdate: (VariantValue & { id: string })[];
  toDelete: string[];
}

/** What has to change in the database to turn the existing rows into the edited ones. Unchanged rows produce no request. */
export function diffVariants(existing: readonly ExistingVariant[], edited: readonly VariantValue[]): VariantDiff {
  const byId = new Map(existing.map((v) => [v.id, v]));
  const keptIds = new Set<string>();
  const toInsert: VariantValue[] = [];
  const toUpdate: (VariantValue & { id: string })[] = [];
  for (const row of edited) {
    const old = row.id !== undefined ? byId.get(row.id) : undefined;
    if (row.id === undefined || old === undefined) {
      toInsert.push({ size: row.size, color: row.color, stock: row.stock, sku: row.sku });
      continue;
    }
    keptIds.add(old.id);
    if (old.size !== row.size || old.color !== row.color || old.stock !== row.stock || old.sku !== row.sku) toUpdate.push({ ...row, id: old.id });
  }
  return { toInsert, toUpdate, toDelete: existing.filter((v) => !keptIds.has(v.id)).map((v) => v.id) };
}

// ---------- images ----------

export type FileCheck = { ok: true } | { ok: false; message: string };

export function validateImageFile(file: { type: string; size: number }, existingCount: number): FileCheck {
  if (existingCount >= MAX_IMAGES) return { ok: false, message: `A product can have at most ${MAX_IMAGES} photos.` };
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return { ok: false, message: 'Use a PNG, JPEG or WebP image.' };
  if (file.size <= 0) return { ok: false, message: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, message: 'The photo is larger than 3 MB.' };
  return { ok: true };
}

export function extensionFor(mime: string): 'png' | 'jpg' | 'webp' | null {
  return mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : null;
}

/** "<organization id>/<product id>/<file id>.<ext>": the folder layout the storage policy and the database trigger require. */
export function imageStoragePath(orgId: string, productId: string, fileId: string, mime: string): string | null {
  const ext = extensionFor(mime);
  return ext === null ? null : `${orgId}/${productId}/${fileId}.${ext}`;
}

// ---------- publishing ----------

/** What is still missing before a product can be published (the database refuses otherwise). Empty means ready. */
export function publishBlockers(input: { variantCount: number; imageCount: number }): string[] {
  const out: string[] = [];
  if (input.variantCount < 1) out.push('Add at least one variant (size / colour with stock).');
  if (input.imageCount < 1) out.push('Add at least one photo.');
  return out;
}

// ---------- shop profile ----------

export interface ShopForm { name: string; description: string; website: string; contactEmail: string }
export type ShopCheck =
  | { ok: true; value: { name: string; description: string | null; website: string | null; contactEmail: string | null } }
  | { ok: false; errors: Partial<Record<keyof ShopForm, string>> };

export function validateShopForm(form: ShopForm): ShopCheck {
  const errors: Partial<Record<keyof ShopForm, string>> = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 120) errors.name = 'The shop name must be 2 to 120 characters.';
  const description = form.description.trim();
  if (description.length > 2000) errors.description = 'Use at most 2000 characters.';
  const website = form.website.trim();
  if (website !== '' && !/^https?:\/\/[^\s]+$/i.test(website)) errors.website = 'Enter a full address starting with http:// or https://.';
  const email = form.contactEmail.trim();
  if (email !== '' && !/^[^@\s]+@[^@\s]+$/.test(email)) errors.contactEmail = 'Enter a valid email address.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, description: description === '' ? null : description, website: website === '' ? null : website, contactEmail: email === '' ? null : email } };
}

// ---------- errors ----------

/** Turns a database error into a message a seller can act on. */
export function mapSellerError(error: { code?: string | undefined; message?: string | undefined } | null | undefined): string {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  if (/product_needs_variant/.test(text)) return 'Add at least one variant before publishing.';
  if (/product_needs_image/.test(text)) return 'Add at least one photo before publishing.';
  if (/product_incomplete/.test(text)) return 'Save the product as a draft first, then add variants and photos before publishing.';
  if (/product_limit/.test(text)) return 'This shop has reached the limit of 200 products. Delete or archive some first.';
  if (/variant_limit/.test(text)) return `A product can have at most ${MAX_VARIANTS} variants.`;
  if (/image_limit/.test(text)) return `A product can have at most ${MAX_IMAGES} photos.`;
  if (/invalid_image_path/.test(text)) return 'That photo could not be attached to this product.';
  if (/23505|duplicate key/.test(text)) return 'Another variant already has that size and colour.';
  if (/42501|row-level security|permission denied/i.test(text)) return 'You do not have permission to change this. Only active shop owners and managers can edit products.';
  return 'Could not save. Please try again.';
}
