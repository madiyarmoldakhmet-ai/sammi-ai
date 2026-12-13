import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { ORG_TYPE_LABELS } from '@/features/business/applicationSchemas';
import { Notice } from '@/shared/ui/ui';
import { fetchCart, setCartItem } from './cartApi';
import { nextCartQuantity } from './cartLogic';
import { categoryPath } from './categories';
import { EmptyState, Loading, MarketShell, ProductImage, ghostButton } from './components';
import { useCategories, useCurrency } from './hooks';
import { fetchProduct } from './marketplaceApi';
import { formatPrice } from './money';
import { defaultSelection, isOptionAvailable, maxPurchasable, optionLists, pickVariant, stockLabel } from './variantPicker';

export function ProductPage() {
  const { productId = '' } = useParams();
  const { status: authStatus } = useAuth();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const product = useQuery({ queryKey: ['mk-product', productId], queryFn: () => fetchProduct(productId) });
  const categories = useCategories();
  const currency = useCurrency();

  const [selected, setSelected] = useState<{ size: string; color: string } | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [photo, setPhoto] = useState(0);

  const addToCart = useMutation({
    mutationFn: async (variantId: string) => {
      const existing = (await fetchCart()).find((l) => l.variantId === variantId)?.quantity ?? 0;
      const next = nextCartQuantity(existing, quantity);
      if (!next.ok) throw new Error(next.message);
      await setCartItem(variantId, next.quantity);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cart'] });
      await queryClient.invalidateQueries({ queryKey: ['cart-count'] });
    },
  });

  if (product.isPending) return <MarketShell title="Product"><Loading>Loading product…</Loading></MarketShell>;
  if (product.isError) {
    return (
      <MarketShell title="Product">
        <Notice kind="error">{product.error.message}</Notice>
        <button type="button" className={ghostButton} onClick={() => void product.refetch()}>Try again</button>
      </MarketShell>
    );
  }
  const p = product.data;
  if (p === null) {
    return (
      <MarketShell title="Product not found">
        <EmptyState title="This product does not exist or is not available."><Link className="underline underline-offset-4" to="/buy">Back to the catalog</Link></EmptyState>
      </MarketShell>
    );
  }

  const money = currency.data ?? 'USD';
  const variants = p.product_variants;
  const { sizes, colors } = optionLists(variants);
  const sel = selected ?? defaultSelection(variants);
  const variant = pickVariant(variants, sel.size, sel.color);
  const stock = variant?.stock ?? 0;
  const label = variant ? stockLabel(stock) : null;
  const maxQty = maxPurchasable(stock);
  const qty = Math.min(Math.max(1, quantity), Math.max(1, maxQty));
  const crumbs = categoryPath(categories.data ?? [], p.category_id);
  const images = p.product_images;
  const shownImage = images[Math.min(photo, images.length - 1)] ?? null;
  const seller = p.organizations;
  const canBuy = p.status === 'active' && variant !== null && stock > 0;

  return (
    <MarketShell title={p.title}>
      <nav aria-label="Breadcrumb" className="-mt-6 text-sm text-gray-600">
        <Link className="underline underline-offset-4" to="/buy">Buy</Link>
        {crumbs.map((c) => (
          <span key={c.id}> / <Link className="underline underline-offset-4" to={`/buy?category=${c.slug}`}>{c.name}</Link></span>
        ))}
      </nav>

      {p.status !== 'active' ? <Notice kind="info">This product is not published ({p.status}). Only your shop can see this page.</Notice> : null}

      <div className="grid gap-10 md:grid-cols-2">
        <section aria-label="Photos" className="space-y-3">
          <div className="aspect-[4/5] overflow-hidden bg-gray-100">
            <ProductImage path={shownImage?.storage_path ?? null} alt={shownImage?.alt ?? p.title} className="h-full w-full" />
          </div>
          {images.length > 1 ? (
            <ul className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <li key={img.id}>
                  <button type="button" aria-label={`Show photo ${i + 1} of ${images.length}`} aria-current={i === photo ? 'true' : undefined} onClick={() => setPhoto(i)}
                    className={`block h-16 w-14 overflow-hidden border ${i === photo ? 'border-ink' : 'border-gray-200'}`}>
                    <ProductImage path={img.storage_path} alt="" className="h-full w-full" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="space-y-6">
          <p className="text-2xl">{formatPrice(p.price_cents, money)}</p>
          {p.description ? <p className="whitespace-pre-line text-gray-800">{p.description}</p> : null}

          {sizes.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Size</legend>
              <div className="flex flex-wrap gap-2">
                {sizes.map((s) => {
                  const available = isOptionAvailable(variants, 'size', s, colors.length > 0 ? sel.color : null);
                  return (
                    <button key={s} type="button" aria-pressed={sel.size === s} onClick={() => { setSelected({ ...sel, size: s }); setQuantity(1); addToCart.reset(); }}
                      className={`border px-4 py-2 text-sm ${sel.size === s ? 'border-ink bg-ink text-paper' : 'border-gray-200'} ${available ? '' : 'text-gray-400 line-through'}`}>
                      {s}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
          {colors.length > 0 ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Colour</legend>
              <div className="flex flex-wrap gap-2">
                {colors.map((c) => {
                  const available = isOptionAvailable(variants, 'color', c, sizes.length > 0 ? sel.size : null);
                  return (
                    <button key={c} type="button" aria-pressed={sel.color === c} onClick={() => { setSelected({ ...sel, color: c }); setQuantity(1); addToCart.reset(); }}
                      className={`border px-4 py-2 text-sm ${sel.color === c ? 'border-ink bg-ink text-paper' : 'border-gray-200'} ${available ? '' : 'text-gray-400 line-through'}`}>
                      {c}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null}

          <p aria-live="polite" className={`text-sm ${label?.kind === 'out' ? 'text-danger' : 'text-gray-800'}`}>
            {variant === null ? 'This combination is not available.' : label?.text}
          </p>

          {p.status === 'active' ? (
            authStatus === 'authenticated' ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <label htmlFor="mk-qty" className="text-sm font-medium">Quantity</label>
                  <select id="mk-qty" value={qty} disabled={!canBuy} onChange={(e) => { setQuantity(Number(e.target.value)); addToCart.reset(); }} className="border border-gray-200 bg-paper px-3 py-2">
                    {Array.from({ length: Math.max(1, maxQty) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <button type="button" disabled={!canBuy || addToCart.isPending} onClick={() => variant && addToCart.mutate(variant.id)}
                  className="w-full bg-ink px-6 py-3.5 text-base font-medium text-paper transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
                  {addToCart.isPending ? 'Adding…' : canBuy ? 'Add to cart' : 'Unavailable'}
                </button>
                {addToCart.isError ? <Notice kind="error">{addToCart.error.message}</Notice> : null}
                {addToCart.isSuccess ? <Notice kind="success">Added to your cart. <Link className="underline underline-offset-4" to="/cart">View cart</Link></Notice> : null}
              </div>
            ) : authStatus === 'loading' ? null : (
              <p className="text-sm">
                <Link className="underline underline-offset-4" to={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link> to add this to your cart.
              </p>
            )
          ) : null}

          <section aria-labelledby="mk-seller-h" className="space-y-1 border-t border-gray-200 pt-6">
            <h2 id="mk-seller-h" className="text-sm font-semibold">Sold by</h2>
            <p>
              <Link className="underline underline-offset-4" to={`/buy/shops/${seller.slug}`}>{seller.name}</Link>
              <span className="text-sm text-gray-600"> · {(ORG_TYPE_LABELS as Record<string, string>)[seller.org_type] ?? seller.org_type}</span>
            </p>
            {seller.description ? <p className="text-sm text-gray-600">{seller.description}</p> : null}
            {seller.website ? <p className="text-sm"><a className="underline underline-offset-4" href={seller.website} target="_blank" rel="noopener noreferrer">{seller.website}</a></p> : null}
          </section>
        </section>
      </div>
    </MarketShell>
  );
}
