import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Notice } from '@/shared/ui/ui';
import {
  DEFAULT_FILTERS, SORT_KEYS, SORT_LABELS, hasActiveFilters, pageCount, parseFilters, serializeFilters, toSearchArgs, type CatalogFilters, type SortKey,
} from './catalogQuery';
import { buildTree, findBySlug } from './categories';
import { EmptyState, Loading, MarketShell, Pagination, ghostButton } from './components';
import { useCategories, useCurrency } from './hooks';
import { fetchFacets, searchProducts } from './marketplaceApi';
import { centsToInput, parsePriceInput } from './money';
import { ProductCard } from './ProductCard';

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function BuyCatalogPage() {
  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params);
  const categories = useCategories();
  const currency = useCurrency();
  const facets = useQuery({ queryKey: ['mk-facets'], queryFn: fetchFacets, staleTime: 60_000 });

  const key = serializeFilters(filters).toString();
  const results = useQuery({
    queryKey: ['mk-products', key],
    queryFn: () => searchProducts(toSearchArgs(filters, categories.data ?? [])),
    enabled: categories.data !== undefined,
  });

  const update = (patch: Partial<CatalogFilters>) => setParams(serializeFilters({ ...filters, page: 1, ...patch }));

  const [search, setSearch] = useState<string | null>(null);
  const [minText, setMinText] = useState<string | null>(null);
  const [maxText, setMaxText] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const searchValue = search ?? filters.q;
  const minValue = minText ?? (filters.minPriceCents === null ? '' : centsToInput(filters.minPriceCents));
  const maxValue = maxText ?? (filters.maxPriceCents === null ? '' : centsToInput(filters.maxPriceCents));

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    update({ q: searchValue.trim() });
    setSearch(null);
  };
  const onPrice = (e: FormEvent) => {
    e.preventDefault();
    const min = minValue.trim() === '' ? null : parsePriceInput(minValue);
    const max = maxValue.trim() === '' ? null : parsePriceInput(maxValue);
    if ((min && !min.ok) || (max && !max.ok)) {
      setPriceError('Enter prices like 19.99.');
      return;
    }
    setPriceError(null);
    update({ minPriceCents: min?.ok ? min.cents : null, maxPriceCents: max?.ok ? max.cents : null });
    setMinText(null);
    setMaxText(null);
  };
  const clearAll = () => {
    setSearch(null); setMinText(null); setMaxText(null); setPriceError(null);
    setParams(serializeFilters({ ...DEFAULT_FILTERS }));
  };

  const tree = buildTree(categories.data ?? []);
  const activeCategory = findBySlug(categories.data ?? [], filters.category);
  const total = results.data?.total ?? 0;
  const pages = pageCount(total);
  const money = currency.data ?? 'USD';

  return (
    <MarketShell title="Buy" intro="Ready-made clothing from independent shops and brands.">
      <form role="search" onSubmit={onSearch} className="flex gap-2">
        <label htmlFor="mk-search" className="sr-only">Search products</label>
        <input id="mk-search" type="search" value={searchValue} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or description" maxLength={100}
          className="min-w-0 flex-1 border border-gray-200 bg-paper px-4 py-3 outline-none focus:border-ink" />
        <button type="submit" className="bg-ink px-6 py-3 text-paper transition-colors hover:bg-brand-600">Search</button>
      </form>

      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <aside aria-label="Filters" className="space-y-6">
          <section aria-labelledby="mk-cat-h" className="space-y-2">
            <h2 id="mk-cat-h" className="text-sm font-semibold">Category</h2>
            {categories.isPending ? <Loading /> : categories.isError ? <Notice kind="error">{categories.error.message}</Notice> : (
              <ul className="space-y-1 text-sm">
                <li>
                  <button type="button" className={filters.category === null ? 'font-semibold underline underline-offset-4' : 'underline-offset-4 hover:underline'} onClick={() => update({ category: null })}>All</button>
                </li>
                {tree.map((top) => (
                  <li key={top.id}>
                    <button type="button" className={filters.category === top.slug ? 'font-semibold underline underline-offset-4' : 'underline-offset-4 hover:underline'} onClick={() => update({ category: top.slug })}>{top.name}</button>
                    {top.children.length > 0 && (filters.category === top.slug || top.children.some((c) => c.slug === filters.category)) ? (
                      <ul className="ml-4 mt-1 space-y-1">
                        {top.children.map((c) => (
                          <li key={c.id}>
                            <button type="button" className={filters.category === c.slug ? 'font-semibold underline underline-offset-4' : 'underline-offset-4 hover:underline'} onClick={() => update({ category: c.slug })}>{c.name}</button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <form onSubmit={onPrice} className="space-y-2" aria-labelledby="mk-price-h">
            <h2 id="mk-price-h" className="text-sm font-semibold">Price ({money})</h2>
            <div className="flex items-center gap-2">
              <label htmlFor="mk-min" className="sr-only">Minimum price</label>
              <input id="mk-min" inputMode="decimal" value={minValue} onChange={(e) => setMinText(e.target.value)} placeholder="Min" className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm outline-none focus:border-ink" />
              <span aria-hidden="true">–</span>
              <label htmlFor="mk-max" className="sr-only">Maximum price</label>
              <input id="mk-max" inputMode="decimal" value={maxValue} onChange={(e) => setMaxText(e.target.value)} placeholder="Max" className="w-full border border-gray-200 bg-paper px-3 py-2 text-sm outline-none focus:border-ink" />
            </div>
            {priceError ? <p className="text-sm text-danger" role="alert">{priceError}</p> : null}
            <button type="submit" className={ghostButton}>Apply</button>
          </form>

          {facets.data && facets.data.sizes.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Size</legend>
              <div className="flex flex-wrap gap-2">
                {facets.data.sizes.map((s) => (
                  <label key={s} className={`cursor-pointer border px-3 py-1.5 text-sm ${filters.sizes.includes(s) ? 'border-ink bg-ink text-paper' : 'border-gray-200'}`}>
                    <input type="checkbox" className="sr-only" checked={filters.sizes.includes(s)} onChange={() => update({ sizes: toggle(filters.sizes, s) })} />
                    {s}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {facets.data && facets.data.colors.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Colour</legend>
              <div className="flex flex-wrap gap-2">
                {facets.data.colors.map((c) => (
                  <label key={c} className={`cursor-pointer border px-3 py-1.5 text-sm ${filters.colors.includes(c) ? 'border-ink bg-ink text-paper' : 'border-gray-200'}`}>
                    <input type="checkbox" className="sr-only" checked={filters.colors.includes(c)} onChange={() => update({ colors: toggle(filters.colors, c) })} />
                    {c}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={filters.inStock} onChange={(e) => update({ inStock: e.target.checked })} />
            In stock only
          </label>
          {hasActiveFilters(filters) ? <button type="button" className="text-sm underline underline-offset-4" onClick={clearAll}>Clear all filters</button> : null}
        </aside>

        <section aria-label="Products" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p aria-live="polite" className="text-gray-600">
              {results.data ? `${total} ${total === 1 ? 'product' : 'products'}${activeCategory ? ` in ${activeCategory.name}` : ''}` : ''}
            </p>
            <label className="flex items-center gap-2">
              Sort
              <select value={filters.sort} onChange={(e) => update({ sort: e.target.value as SortKey })} className="border border-gray-200 bg-paper px-3 py-2">
                {SORT_KEYS.map((k) => <option key={k} value={k}>{SORT_LABELS[k]}</option>)}
              </select>
            </label>
          </div>

          {results.isPending ? <Loading>Loading products…</Loading> : results.isError ? (
            <div className="space-y-3">
              <Notice kind="error">{results.error.message}</Notice>
              <button type="button" className={ghostButton} onClick={() => void results.refetch()}>Try again</button>
            </div>
          ) : results.data.rows.length === 0 ? (
            filters.page > 1 ? (
              <EmptyState title="There are no more products on this page."><button type="button" className="underline underline-offset-4" onClick={() => update({ page: 1 })}>Go to the first page</button></EmptyState>
            ) : hasActiveFilters(filters) ? (
              <EmptyState title="No products match your search or filters."><button type="button" className="underline underline-offset-4" onClick={clearAll}>Clear all filters</button></EmptyState>
            ) : (
              <EmptyState title="No products are listed yet.">
                Shops add their products here. Do you sell clothing? <Link className="underline underline-offset-4" to="/seller">Open the seller area</Link>.
              </EmptyState>
            )
          ) : (
            <>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
                {results.data.rows.map((p) => <ProductCard key={p.id} product={p} currency={money} />)}
              </ul>
              <Pagination page={filters.page} pages={pages} onPage={(page) => update({ page })} />
            </>
          )}
        </section>
      </div>
    </MarketShell>
  );
}
