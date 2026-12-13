import { useMemo, useState, type ReactNode } from 'react';
import { Notice } from '@/shared/ui/ui';
import { formatAssetLabel } from '@/features/assets/assetId';
import { useAssetPicture } from '@/features/assets/useUserAssets';
import {
  ALL_CATEGORIES, LIBRARY_CATEGORIES, LIBRARY_ITEMS, LIBRARY_UNCLASSIFIED, NO_FILTER, categoryCounts, categoryLabel, filterLibrary, isFiltering, sourceCounts, subcategoryLabel,
  type CategoryId, type ImageItem, type LibraryFilter, type LibraryItem, type SourceFilter,
} from './libraryItems';
import { libraryPreview } from './libraryPreview';

interface Props {
  /** The action shown on each item (a button in the editor, a link on the Library page). */
  actionFor: (item: LibraryItem) => ReactNode;
  /** Narrow layout for the editor side panel. */
  compact?: boolean;
  /** Which items to browse. Defaults to the built-in library; pass built-in + the user's images to browse both (the source filter then appears). */
  items?: readonly LibraryItem[];
  /** Extra controls under an item (rename and delete for the user's own images). */
  extraFor?: (item: LibraryItem) => ReactNode;
}

const SOURCE_LABELS: Record<SourceFilter, string> = { all: 'All sources', builtin: 'Built-in', user: 'My uploads' };

const chip = (active: boolean) => `border px-3 py-1.5 text-sm transition-colors ${active ? 'border-ink bg-ink text-paper' : 'border-gray-200 hover:bg-gray-50'}`;

/** Search, categories, subcategories and a grid of previews. Pure browsing: it never changes a design by itself. */
export function LibraryBrowser({ actionFor, extraFor, compact = false, items = LIBRARY_ITEMS }: Props) {
  const [filter, setFilter] = useState<LibraryFilter>(NO_FILTER);
  const source = filter.source ?? 'all';
  const shown = useMemo(() => filterLibrary(items, filter), [items, filter]);
  const counts = useMemo(() => categoryCounts(items, filter.query, source), [items, filter.query, source]);
  const sources = useMemo(() => sourceCounts(items, filter), [items, filter]);
  const hasUserItems = useMemo(() => items.some((i) => i.source === 'user'), [items]);
  const categories = hasUserItems ? ALL_CATEGORIES : LIBRARY_CATEGORIES;
  const category = ALL_CATEGORIES.find((c) => c.id === filter.categoryId);

  const pickCategory = (id: CategoryId | 'all') => setFilter((f) => ({ ...f, categoryId: id, subcategoryId: 'all' }));

  return (
    <div className="space-y-4">
      {LIBRARY_UNCLASSIFIED.length > 0 ? <Notice kind="error">Some components could not be listed: {LIBRARY_UNCLASSIFIED.join(', ')}.</Notice> : null}

      <div>
        <label htmlFor="lib-search" className="sr-only">Search components by name</label>
        <input
          id="lib-search" type="search" placeholder="Search by name" value={filter.query} onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
          className="w-full border border-gray-200 bg-paper px-4 py-2.5"
        />
      </div>

      {hasUserItems ? (
        <div role="group" aria-label="Source" className="flex flex-wrap gap-2">
          {(['all', 'builtin', 'user'] as const).map((src) => (
            <button key={src} type="button" aria-pressed={source === src} onClick={() => setFilter((f) => ({ ...f, source: src }))} className={chip(source === src)}>
              {SOURCE_LABELS[src]} ({sources[src]})
            </button>
          ))}
        </div>
      ) : null}

      <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={filter.categoryId === 'all'} onClick={() => pickCategory('all')} className={chip(filter.categoryId === 'all')}>
          All ({counts.all})
        </button>
        {categories.map((c) => (
          <button key={c.id} type="button" aria-pressed={filter.categoryId === c.id} onClick={() => pickCategory(c.id)} className={chip(filter.categoryId === c.id)}>
            {c.label} ({counts[c.id]})
          </button>
        ))}
      </div>

      {category ? (
        <div role="group" aria-label="Subcategory" className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={filter.subcategoryId === 'all'} onClick={() => setFilter((f) => ({ ...f, subcategoryId: 'all' }))} className={chip(filter.subcategoryId === 'all')}>
            All {category.label.toLowerCase()}
          </button>
          {category.subcategories.map((s) => (
            <button key={s.id} type="button" aria-pressed={filter.subcategoryId === s.id} onClick={() => setFilter((f) => ({ ...f, subcategoryId: s.id }))} className={chip(filter.subcategoryId === s.id)}>
              {s.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center justify-between text-sm text-gray-600" aria-live="polite">
        <span>{shown.length === 1 ? '1 component' : `${shown.length} components`}</span>
        {isFiltering(filter) ? (
          <button type="button" className="underline underline-offset-4" onClick={() => setFilter(NO_FILTER)}>Clear filters</button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="border border-dashed border-gray-200 p-8 text-center text-sm text-gray-600">The library has no components yet.</p>
      ) : shown.length === 0 ? (
        <div className="space-y-3 border border-dashed border-gray-200 p-8 text-center text-sm text-gray-600">
          <p>No components match your search.</p>
          <button type="button" className="underline underline-offset-4" onClick={() => setFilter(NO_FILTER)}>Clear filters</button>
        </div>
      ) : (
        <ul className={`grid gap-3 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
          {shown.map((item) => <LibraryCard key={item.id} item={item} action={actionFor(item)} extra={extraFor?.(item)} />)}
        </ul>
      )}
    </div>
  );
}

/** Picture of an uploaded image, loaded from the user's private storage. */
function AssetThumb({ item }: { item: ImageItem }) {
  const picture = useAssetPicture(item.asset);
  if (picture) return <img src={picture} alt="" loading="lazy" draggable={false} className="max-h-full max-w-full object-contain" />;
  return <span className="px-2 text-center text-xs text-gray-600">{picture === null ? 'Preview unavailable' : 'Loading…'}</span>;
}

function LibraryCard({ item, action, extra }: { item: LibraryItem; action: ReactNode; extra?: ReactNode }) {
  const preview = useMemo(() => libraryPreview(item), [item]);
  return (
    <li className="flex flex-col gap-2 border border-gray-200 p-2" data-testid={`item-${item.id}`}>
      <div className="flex h-24 items-center justify-center bg-gray-100">
        {item.type === 'image' ? (
          <AssetThumb item={item} />
        ) : preview ? (
          <img src={preview} alt="" loading="lazy" draggable={false} className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="px-2 text-center text-xs text-gray-600">Preview unavailable</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={item.name}>{item.name}</p>
        {item.type === 'image' ? (
          <p className="truncate text-xs text-gray-600" title={item.id}>{formatAssetLabel(item.asset.id)} · {item.asset.width}×{item.asset.height}px</p>
        ) : (
          <p className="truncate text-xs text-gray-600">{categoryLabel(item.categoryId)} · {subcategoryLabel(item.categoryId, item.subcategoryId)}</p>
        )}
      </div>
      {action}
      {extra}
    </li>
  );
}
