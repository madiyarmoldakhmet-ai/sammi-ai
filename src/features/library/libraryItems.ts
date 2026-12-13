import { CATALOG, type CatalogEntry } from '@/features/editor/model/catalog';
import { MATERIALS } from '@/features/editor/model/materials';
import { parseBuiltinAssetId, userAssetKey } from '@/features/assets/assetId';
import type { UserAsset } from '@/features/assets/assets';

/**
 * The Asset Library is a VIEW over what the editor really has: every part comes from CATALOG and every fabric from
 * MATERIALS (nothing is listed here that the editor cannot place). This file only adds categories on top.
 *
 * Stage 6.2 adds a second source: the user's own uploaded images (`source: 'user'`, type 'image'). They are NOT part of
 * LIBRARY_ITEMS (which stays exactly the built-in library, usable without an account); callers combine the two lists
 * and pass them to the same filter functions, which now also understand the source.
 */

export const LIBRARY_CATEGORIES = [
  { id: 'fabrics', label: 'Fabrics & textures', subcategories: [{ id: 'woven', label: 'Woven' }, { id: 'knit', label: 'Knit & fleece' }, { id: 'leather', label: 'Leather' }] },
  { id: 'pockets', label: 'Pockets', subcategories: [{ id: 'applied', label: 'Patch & flap' }, { id: 'inset', label: 'Set-in (welt)' }] },
  { id: 'fasteners', label: 'Buttons & fasteners', subcategories: [{ id: 'buttons', label: 'Buttons' }, { id: 'zippers', label: 'Zippers' }, { id: 'buckles', label: 'Buckles' }] },
  { id: 'collars-sleeves', label: 'Collars & sleeves', subcategories: [{ id: 'collars', label: 'Collars' }, { id: 'sleeves', label: 'Sleeves & cuffs' }] },
  { id: 'decor', label: 'Decorative elements', subcategories: [{ id: 'patches', label: 'Patches' }, { id: 'shapes', label: 'Shapes' }, { id: 'text', label: 'Text' }, { id: 'panels', label: 'Color panels' }] },
  { id: 'details', label: 'Seams & other details', subcategories: [{ id: 'stitching', label: 'Stitching' }, { id: 'slits', label: 'Slits' }, { id: 'belts', label: 'Belts' }] },
] as const;

/** The category that holds the user's uploaded images. Kept apart from LIBRARY_CATEGORIES, which describes the built-in library only. */
export const USER_CATEGORY = { id: 'uploads', label: 'My images', subcategories: [{ id: 'images', label: 'Images' }] } as const;

export type CategoryId = (typeof LIBRARY_CATEGORIES)[number]['id'] | (typeof USER_CATEGORY)['id'];
export interface CategoryInfo { id: CategoryId; label: string; subcategories: readonly { id: string; label: string }[] }
/** Every category the browser can show, built-in first. */
export const ALL_CATEGORIES: readonly CategoryInfo[] = [...LIBRARY_CATEGORIES, USER_CATEGORY];

export type LibraryItemType = 'part' | 'fabric' | 'image';
/** 'builtin' = shipped with the editor; 'user' = uploaded by the signed-in user (Stage 6.2). */
export type LibrarySource = 'builtin' | 'user';

interface Base {
  /** Stable id, also used in links: "part:pocket/patch" or "fabric:denim". */
  id: string;
  name: string;
  categoryId: CategoryId;
  subcategoryId: string;
  source: LibrarySource;
}
export type PartItem = Base & { type: 'part'; kind: string; variant: string };
export type FabricItem = Base & { type: 'fabric'; materialId: string };
/** An uploaded picture. `id` is `asset:<uuid>`; the asset itself carries size and storage path. */
export type ImageItem = Base & { type: 'image'; asset: UserAsset };
/** What the editor ships with. LIBRARY_ITEMS is made of these only. */
export type BuiltinItem = PartItem | FabricItem;
export type LibraryItem = BuiltinItem | ImageItem;

/** A library item for an uploaded image. */
export function userAssetItem(asset: UserAsset): ImageItem {
  return { id: userAssetKey(asset.id), type: 'image', name: asset.name, categoryId: USER_CATEGORY.id, subcategoryId: USER_CATEGORY.subcategories[0].id, source: 'user', asset };
}

/** Where each existing editor part belongs. Every CATALOG entry must appear exactly once (a test enforces it). */
const PART_CLASS: Record<string, readonly [CategoryId, string]> = {
  'pocket/patch': ['pockets', 'applied'],
  'pocket/flap': ['pockets', 'applied'],
  'pocket/welt': ['pockets', 'inset'],
  'button/round': ['fasteners', 'buttons'],
  'button/snap': ['fasteners', 'buttons'],
  'zipper/vertical': ['fasteners', 'zippers'],
  'buckle/square': ['fasteners', 'buckles'],
  'collar/shirt': ['collars-sleeves', 'collars'],
  'collar/mandarin': ['collars-sleeves', 'collars'],
  'collar/round': ['collars-sleeves', 'collars'],
  'sleeve/band': ['collars-sleeves', 'sleeves'],
  'cuff/band': ['collars-sleeves', 'sleeves'],
  'patch/square': ['decor', 'patches'],
  'patch/round': ['decor', 'patches'],
  'print/circle': ['decor', 'shapes'],
  'print/square': ['decor', 'shapes'],
  'print/triangle': ['decor', 'shapes'],
  'print/star': ['decor', 'shapes'],
  'print/heart': ['decor', 'shapes'],
  'print/stripes': ['decor', 'shapes'],
  'logo/text': ['decor', 'text'],
  'insert/panel': ['decor', 'panels'],
  'seam/stitch': ['details', 'stitching'],
  'slit/slit': ['details', 'slits'],
  'belt/strap': ['details', 'belts'],
};

const FABRIC_CLASS: Record<string, string> = {
  cotton: 'woven', denim: 'woven', linen: 'woven', corduroy: 'woven', satin: 'woven',
  wool: 'knit', fleece: 'knit',
  leather: 'leather',
};

export const partId = (kind: string, variant: string) => `part:${kind}/${variant}`;
export const fabricId = (materialId: string) => `fabric:${materialId}`;

export type ParsedItemId = { type: 'part'; kind: string; variant: string } | { type: 'fabric'; materialId: string };

/**
 * Strict parser for BUILT-IN ids that arrive from links; anything unexpected returns null. User image ids
 * (`asset:<uuid>`) are handled by parseAssetId in features/assets; this function keeps its Stage 6.1 contract.
 */
export function parseLibraryItemId(raw: string | null | undefined): ParsedItemId | null {
  const ref = parseBuiltinAssetId(raw);
  if (!ref) return null;
  return ref.type === 'part' ? { type: 'part', kind: ref.kind, variant: ref.variant } : { type: 'fabric', materialId: ref.materialId };
}

export interface BuiltLibrary {
  items: BuiltinItem[];
  /** Components that exist in the editor but have no category. Never shown; a test fails if this is not empty. */
  unclassified: string[];
}

export function buildLibrary(catalog: readonly CatalogEntry[] = CATALOG, materials: readonly { id: string; label: string }[] = MATERIALS): BuiltLibrary {
  const items: BuiltinItem[] = [];
  const unclassified: string[] = [];

  for (const m of materials) {
    const sub = FABRIC_CLASS[m.id];
    if (!sub) { unclassified.push(fabricId(m.id)); continue; }
    items.push({ id: fabricId(m.id), type: 'fabric', name: m.label, categoryId: 'fabrics', subcategoryId: sub, source: 'builtin', materialId: m.id });
  }
  for (const c of catalog) {
    const cls = PART_CLASS[`${c.kind}/${c.variant}`];
    if (!cls) { unclassified.push(partId(c.kind, c.variant)); continue; }
    items.push({ id: partId(c.kind, c.variant), type: 'part', name: c.label, categoryId: cls[0], subcategoryId: cls[1], source: 'builtin', kind: c.kind, variant: c.variant });
  }

  // Stable display order: categories as listed, then subcategories as listed, then catalog order.
  const catIndex = (id: string) => LIBRARY_CATEGORIES.findIndex((c) => c.id === id);
  const subIndex = (cat: string, sub: string) => LIBRARY_CATEGORIES[catIndex(cat)]?.subcategories.findIndex((s) => s.id === sub) ?? 0;
  items.sort((a, b) => catIndex(a.categoryId) - catIndex(b.categoryId) || subIndex(a.categoryId, a.subcategoryId) - subIndex(b.categoryId, b.subcategoryId));
  return { items, unclassified };
}

const BUILT = buildLibrary();
export const LIBRARY_ITEMS: readonly BuiltinItem[] = BUILT.items;
export const LIBRARY_UNCLASSIFIED: readonly string[] = BUILT.unclassified;

export const findLibraryItem = (id: string | null | undefined, items: readonly LibraryItem[] = LIBRARY_ITEMS): LibraryItem | undefined =>
  items.find((i) => i.id === id);

export type SourceFilter = 'all' | LibrarySource;
export interface LibraryFilter {
  query: string;
  categoryId: CategoryId | 'all';
  /** Only meaningful together with a category. */
  subcategoryId: string | 'all';
  /** Where the item comes from. Missing means 'all' (filters written for Stage 6.1 keep working). */
  source?: SourceFilter;
}
export const NO_FILTER: LibraryFilter = { query: '', categoryId: 'all', subcategoryId: 'all', source: 'all' };
export const isFiltering = (f: LibraryFilter): boolean =>
  f.query.trim() !== '' || f.categoryId !== 'all' || f.subcategoryId !== 'all' || (f.source !== undefined && f.source !== 'all');

/** Search by NAME (case-insensitive substring, literal text) combined with source, category and subcategory. */
export function filterLibrary<T extends LibraryItem>(items: readonly T[], f: LibraryFilter): T[] {
  const q = f.query.trim().toLowerCase();
  const source = f.source ?? 'all';
  return items.filter(
    (i) =>
      (source === 'all' || i.source === source) &&
      (f.categoryId === 'all' || i.categoryId === f.categoryId) &&
      (f.subcategoryId === 'all' || i.subcategoryId === f.subcategoryId) &&
      (q === '' || i.name.toLowerCase().includes(q)),
  );
}

/** How many items each category would show for the current search text and source (used for the category chips). */
export function categoryCounts(items: readonly LibraryItem[], query: string, source: SourceFilter = 'all'): Record<CategoryId | 'all', number> {
  const base = filterLibrary(items, { query, categoryId: 'all', subcategoryId: 'all', source });
  const out = { all: base.length } as Record<CategoryId | 'all', number>;
  for (const c of ALL_CATEGORIES) out[c.id] = base.filter((i) => i.categoryId === c.id).length;
  return out;
}

/** How many items each source would show for the current search text and category (used for the source chips). */
export function sourceCounts(items: readonly LibraryItem[], f: Pick<LibraryFilter, 'query' | 'categoryId' | 'subcategoryId'>): Record<SourceFilter, number> {
  const count = (source: SourceFilter) => filterLibrary(items, { ...f, source }).length;
  return { all: count('all'), builtin: count('builtin'), user: count('user') };
}

export const categoryLabel = (id: CategoryId): string => ALL_CATEGORIES.find((c) => c.id === id)?.label ?? id;
export const subcategoryLabel = (cat: CategoryId, sub: string): string => ALL_CATEGORIES.find((c) => c.id === cat)?.subcategories.find((s) => s.id === sub)?.label ?? sub;
