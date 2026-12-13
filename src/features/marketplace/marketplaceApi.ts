import { z } from 'zod';
import { supabase } from '@/shared/lib/supabase';
import type { Category } from './categories';
import type { SearchArgs } from './catalogQuery';
import {
  CategoryRowSchema, FacetsRowSchema, ProductDetailSchema, ProductListRowSchema, SellerSchema, parseRows, toCategory, type Facets, type ProductDetail,
  type ProductListRow, type Seller,
} from './marketplaceSchemas';

export const PRODUCT_BUCKET = 'product-images';

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

const UuidSchema = z.string().uuid();
const SlugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** Public address of a product photo (the bucket is public: the catalog can be browsed without signing in). */
export function productImageUrl(path: string | null): string | null {
  if (path === null || !supabase) return null;
  return supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await client().from('product_categories').select('id, parent_id, slug, name, sort_order');
  if (error) {
    console.error('Category list failed:', error.code, error.message);
    throw new Error('Could not load the categories.');
  }
  return parseRows(CategoryRowSchema, data, 'category').map(toCategory);
}

/** The platform currency (one for the whole marketplace; see marketplace_settings). */
export async function fetchCurrency(): Promise<string> {
  const { data, error } = await client().from('marketplace_settings').select('currency').maybeSingle();
  if (error) {
    console.error('Currency read failed:', error.code, error.message);
    throw new Error('Could not load the marketplace settings.');
  }
  const parsed = z.object({ currency: z.string().regex(/^[A-Z]{3}$/) }).safeParse(data);
  if (!parsed.success) throw new Error('The marketplace currency is not configured.');
  return parsed.data.currency;
}

export interface SearchResult {
  rows: ProductListRow[];
  total: number;
}

export async function searchProducts(args: SearchArgs): Promise<SearchResult> {
  const { data, error } = await client().rpc('marketplace_products', args);
  if (error) {
    console.error('Catalog search failed:', error.code, error.message);
    throw new Error('Could not load the catalog. Please try again.');
  }
  const rows = parseRows(ProductListRowSchema, data, 'product');
  return { rows, total: rows[0]?.total_count ?? 0 };
}

const EMPTY_FACETS: Facets = { sizes: [], colors: [], min_price: null, max_price: null };

export async function fetchFacets(): Promise<Facets> {
  const { data, error } = await client().rpc('marketplace_facets');
  if (error) {
    console.error('Facets failed:', error.code, error.message);
    throw new Error('Could not load the filter options.');
  }
  return parseRows(FacetsRowSchema, data, 'filter')[0] ?? EMPTY_FACETS;
}

const PRODUCT_SELECT =
  'id, title, description, price_cents, status, category_id, organization_id, created_at, ' +
  'product_variants(id, sku, size, color, stock), product_images(id, storage_path, alt, sort_order), ' +
  'organizations(id, name, slug, org_type, description, website, logo_url)';

/** One product with its variants, photos and seller. Row-level security decides who may see it: a draft is visible to its shop only. */
export async function fetchProduct(id: string): Promise<ProductDetail | null> {
  if (!UuidSchema.safeParse(id).success) return null;
  const { data, error } = await client().from('products').select(PRODUCT_SELECT).eq('id', id).maybeSingle();
  if (error) {
    console.error('Product load failed:', error.code, error.message);
    throw new Error('Could not load this product. Please try again.');
  }
  if (!data) return null;
  const parsed = ProductDetailSchema.safeParse(data);
  if (!parsed.success) {
    console.error('Unexpected product format:', parsed.error.issues[0]);
    throw new Error('Received unexpected product data.');
  }
  const detail = parsed.data;
  detail.product_images.sort((a, b) => a.sort_order - b.sort_order);
  return detail;
}

/** A shop's public profile. Only public columns are read (never the contact email). */
export async function fetchShopBySlug(slug: string): Promise<Seller | null> {
  if (!SlugSchema.safeParse(slug).success) return null;
  const { data, error } = await client()
    .from('organizations')
    .select('id, name, slug, org_type, description, website, logo_url')
    .eq('slug', slug)
    .maybeSingle();
  if (error) {
    console.error('Shop load failed:', error.code, error.message);
    throw new Error('Could not load this shop. Please try again.');
  }
  if (!data) return null;
  const parsed = SellerSchema.safeParse(data);
  if (!parsed.success) throw new Error('Received unexpected shop data.');
  return parsed.data;
}
