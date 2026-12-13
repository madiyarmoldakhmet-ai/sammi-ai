export interface Category {
  id: string;
  parentId: string | null;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface CategoryNode extends Category {
  children: Category[];
}

const byOrder = (a: Category, b: Category) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** Two levels (the database allows no more): top-level categories with their children, both sorted. */
export function buildTree(categories: readonly Category[]): CategoryNode[] {
  return categories
    .filter((c) => c.parentId === null)
    .sort(byOrder)
    .map((top) => ({ ...top, children: categories.filter((c) => c.parentId === top.id).sort(byOrder) }));
}

export function findBySlug(categories: readonly Category[], slug: string | null): Category | null {
  return slug === null ? null : (categories.find((c) => c.slug === slug) ?? null);
}

/** The category itself plus its children: choosing "Tops" must also show T-shirts. */
export function categoryAndDescendantIds(categories: readonly Category[], id: string): string[] {
  return [id, ...categories.filter((c) => c.parentId === id).map((c) => c.id)];
}

/** Breadcrumb from the top: [parent, child]. */
export function categoryPath(categories: readonly Category[], id: string | null): Category[] {
  const found = categories.find((c) => c.id === id);
  if (!found) return [];
  const parent = found.parentId === null ? undefined : categories.find((c) => c.id === found.parentId);
  return parent ? [parent, found] : [found];
}
