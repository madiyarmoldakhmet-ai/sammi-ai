import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ORG_TYPE_LABELS } from '@/features/business/applicationSchemas';
import { Notice } from '@/shared/ui/ui';
import { DEFAULT_FILTERS, SORT_KEYS, SORT_LABELS, pageCount, parseFilters, serializeFilters, toSearchArgs, type SortKey } from './catalogQuery';
import { EmptyState, Loading, MarketShell, Pagination, ghostButton } from './components';
import { useCategories, useCurrency } from './hooks';
import { fetchShopBySlug, searchProducts } from './marketplaceApi';
import { ProductCard } from './ProductCard';

/** A shop's public page: its profile and its published products. */
export function ShopPage() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  // Only sorting and paging apply on a shop page; everything else in the URL is ignored.
  const parsed = parseFilters(params);
  const filters = { ...DEFAULT_FILTERS, sort: parsed.sort, page: parsed.page };
  const shop = useQuery({ queryKey: ['mk-shop', slug], queryFn: () => fetchShopBySlug(slug) });
  const categories = useCategories();
  const currency = useCurrency();
  const orgId = shop.data?.id ?? null;
  const results = useQuery({
    queryKey: ['mk-shop-products', orgId, filters.sort, filters.page],
    queryFn: () => searchProducts(toSearchArgs(filters, categories.data ?? [], orgId)),
    enabled: orgId !== null && categories.data !== undefined,
  });

  if (shop.isPending) return <MarketShell title="Shop"><Loading>Loading shop…</Loading></MarketShell>;
  if (shop.isError) {
    return (
      <MarketShell title="Shop">
        <Notice kind="error">{shop.error.message}</Notice>
        <button type="button" className={ghostButton} onClick={() => void shop.refetch()}>Try again</button>
      </MarketShell>
    );
  }
  if (shop.data === null) {
    return (
      <MarketShell title="Shop not found">
        <EmptyState title="This shop does not exist or is not active."><Link className="underline underline-offset-4" to="/buy">Back to the catalog</Link></EmptyState>
      </MarketShell>
    );
  }
  const s = shop.data;
  const money = currency.data ?? 'USD';
  const total = results.data?.total ?? 0;
  const setView = (patch: { sort?: SortKey; page?: number }) => setParams(serializeFilters({ ...filters, page: 1, ...patch }));

  return (
    <MarketShell title={s.name} intro={s.description ?? undefined}>
      <p className="-mt-6 text-sm text-gray-600">
        {(ORG_TYPE_LABELS as Record<string, string>)[s.org_type] ?? s.org_type}
        {s.website ? <> · <a className="underline underline-offset-4" href={s.website} target="_blank" rel="noopener noreferrer">{s.website}</a></> : null}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p aria-live="polite" className="text-gray-600">{results.data ? `${total} ${total === 1 ? 'product' : 'products'}` : ''}</p>
        <label className="flex items-center gap-2">
          Sort
          <select value={filters.sort} onChange={(e) => setView({ sort: e.target.value as SortKey })} className="border border-gray-200 bg-paper px-3 py-2">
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
        <EmptyState title="This shop has no published products yet." />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
            {results.data.rows.map((p) => <ProductCard key={p.id} product={p} currency={money} />)}
          </ul>
          <Pagination page={filters.page} pages={pageCount(total)} onPage={(page) => setView({ page })} />
        </>
      )}
    </MarketShell>
  );
}
