import { z } from 'zod';
import type { CartLine } from './cartLogic';
import type { Category } from './categories';

/** Shapes of what the database returns. Parsing them means a changed or broken response becomes a clear error, not a blank page. */

export const CategoryRowSchema = z.object({
  id: z.string().uuid(),
  parent_id: z.string().uuid().nullable(),
  slug: z.string(),
  name: z.string(),
  sort_order: z.number().int(),
});

export function toCategory(row: z.infer<typeof CategoryRowSchema>): Category {
  return { id: row.id, parentId: row.parent_id, slug: row.slug, name: row.name, sortOrder: row.sort_order };
}

export const ProductListRowSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  price_cents: z.number().int(),
  category_id: z.string().uuid(),
  organization_id: z.string().uuid(),
  org_name: z.string(),
  org_slug: z.string(),
  image_path: z.string().nullable(),
  in_stock: z.boolean(),
  created_at: z.string(),
  total_count: z.coerce.number().int(),
});
export type ProductListRow = z.infer<typeof ProductListRowSchema>;

export const FacetsRowSchema = z.object({
  sizes: z.array(z.string()),
  colors: z.array(z.string()),
  min_price: z.number().int().nullable(),
  max_price: z.number().int().nullable(),
});
export type Facets = z.infer<typeof FacetsRowSchema>;

export const VariantRowSchema = z.object({
  id: z.string().uuid(),
  sku: z.string().nullable(),
  size: z.string(),
  color: z.string(),
  stock: z.number().int(),
});
export type VariantRow = z.infer<typeof VariantRowSchema>;

export const ImageRowSchema = z.object({
  id: z.string().uuid(),
  storage_path: z.string(),
  alt: z.string().nullable(),
  sort_order: z.number().int(),
});
export type ImageRow = z.infer<typeof ImageRowSchema>;

export const SellerSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  org_type: z.string(),
  description: z.string().nullable(),
  website: z.string().nullable(),
  logo_url: z.string().nullable(),
});
export type Seller = z.infer<typeof SellerSchema>;

export const ProductDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  price_cents: z.number().int(),
  status: z.enum(['draft', 'active', 'archived']),
  category_id: z.string().uuid(),
  organization_id: z.string().uuid(),
  created_at: z.string(),
  product_variants: z.array(VariantRowSchema),
  product_images: z.array(ImageRowSchema),
  organizations: SellerSchema,
});
export type ProductDetail = z.infer<typeof ProductDetailSchema>;

export const CartRowSchema = z.object({
  variant_id: z.string().uuid(),
  product_id: z.string().uuid().nullable(),
  title: z.string(),
  size: z.string().nullable(),
  color: z.string().nullable(),
  quantity: z.number().int(),
  unit_price_cents: z.number().int().nullable(),
  price_at_add_cents: z.number().int(),
  stock: z.number().int().nullable(),
  image_path: z.string().nullable(),
  organization_id: z.string().uuid().nullable(),
  org_name: z.string().nullable(),
  org_slug: z.string().nullable(),
  status: z.enum(['ok', 'price_changed', 'insufficient_stock', 'out_of_stock', 'unavailable']),
});

export function toCartLine(row: z.infer<typeof CartRowSchema>): CartLine {
  return {
    variantId: row.variant_id,
    productId: row.product_id,
    title: row.title,
    size: row.size ?? '',
    color: row.color ?? '',
    quantity: row.quantity,
    unitPriceCents: row.unit_price_cents,
    priceAtAddCents: row.price_at_add_cents,
    stock: row.stock,
    imagePath: row.image_path,
    organizationId: row.organization_id,
    orgName: row.org_name,
    orgSlug: row.org_slug,
    status: row.status,
  };
}

export function parseRows<S extends z.ZodTypeAny>(schema: S, data: unknown, what: string): z.infer<S>[] {
  const parsed = z.array(schema).safeParse(data);
  if (!parsed.success) {
    console.error(`Unexpected ${what} format:`, parsed.error.issues[0]);
    throw new Error(`Received unexpected ${what} data.`);
  }
  return parsed.data;
}
