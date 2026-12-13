import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { Notice } from '@/shared/ui/ui';
import { acknowledgePrices, clearCart, fetchCart, setCartItem } from './cartApi';
import { STATUS_TEXT, lineTotalCents, maxQuantityFor, summarizeCart, type CartLine } from './cartLogic';
import { EmptyState, Loading, MarketShell, ProductImage, ghostButton } from './components';
import { useCurrency } from './hooks';
import { formatPrice } from './money';

export function CartPage() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const currency = useCurrency();
  const cart = useQuery({ queryKey: ['cart', userId], queryFn: fetchCart, enabled: userId !== '' });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['cart'] });
    await queryClient.invalidateQueries({ queryKey: ['cart-count'] });
  };
  const change = useMutation({ mutationFn: (v: { variantId: string; quantity: number }) => setCartItem(v.variantId, v.quantity), onSuccess: refresh });
  const accept = useMutation({ mutationFn: acknowledgePrices, onSuccess: refresh });
  const clear = useMutation({ mutationFn: clearCart, onSuccess: refresh });
  const busy = change.isPending || accept.isPending || clear.isPending;

  const money = currency.data ?? 'USD';

  if (cart.isPending) return <MarketShell title="Cart"><Loading>Loading your cart…</Loading></MarketShell>;
  if (cart.isError) {
    return (
      <MarketShell title="Cart">
        <Notice kind="error">{cart.error.message}</Notice>
        <button type="button" className={ghostButton} onClick={() => void cart.refetch()}>Try again</button>
      </MarketShell>
    );
  }
  if (cart.data.length === 0) {
    return (
      <MarketShell title="Cart">
        <EmptyState title="Your cart is empty."><Link className="underline underline-offset-4" to="/buy">Browse the catalog</Link></EmptyState>
      </MarketShell>
    );
  }

  const summary = summarizeCart(cart.data);
  const error = change.error ?? accept.error ?? clear.error;

  const renderLine = (line: CartLine) => {
    const total = lineTotalCents(line);
    const max = maxQuantityFor(line);
    const options = [line.size, line.color].filter((x) => x !== '').join(' · ');
    return (
      <li key={line.variantId} className="grid grid-cols-[5rem_1fr] gap-4 py-5 sm:grid-cols-[5rem_1fr_auto]">
        <div className="h-24 w-20 overflow-hidden bg-gray-100">
          <ProductImage path={line.imagePath} alt={line.title} className="h-full w-full" />
        </div>
        <div className="space-y-1">
          {line.productId && line.status !== 'unavailable' ? (
            <Link to={`/buy/product/${line.productId}`} className="font-medium underline-offset-4 hover:underline">{line.title}</Link>
          ) : (
            <p className="font-medium">{line.title}</p>
          )}
          {options ? <p className="text-sm text-gray-600">{options}</p> : null}
          {line.unitPriceCents !== null ? (
            <p className="text-sm">
              {formatPrice(line.unitPriceCents, money)}
              {line.status === 'price_changed' ? <span className="text-gray-600"> (was {formatPrice(line.priceAtAddCents, money)})</span> : null}
            </p>
          ) : null}
          {line.status !== 'ok' ? <p role="status" className={`text-sm ${line.status === 'price_changed' ? 'text-gray-800' : 'text-danger'}`}>{STATUS_TEXT[line.status]}</p> : null}
          {line.status === 'insufficient_stock' && max > 0 ? (
            <button type="button" className="text-sm underline underline-offset-4" disabled={busy} onClick={() => change.mutate({ variantId: line.variantId, quantity: max })}>Reduce to {max}</button>
          ) : null}
        </div>
        <div className="col-span-2 flex items-center justify-between gap-4 sm:col-span-1 sm:flex-col sm:items-end">
          {line.status === 'unavailable' || line.status === 'out_of_stock' ? (
            <p className="text-sm text-gray-600">Qty {line.quantity}</p>
          ) : (
            <div className="flex items-center border border-gray-200">
              <button type="button" aria-label={`Decrease quantity of ${line.title}`} className="px-3 py-2 disabled:opacity-40" disabled={busy || line.quantity <= 1} onClick={() => change.mutate({ variantId: line.variantId, quantity: line.quantity - 1 })}>−</button>
              <span aria-live="polite" className="min-w-8 text-center text-sm">{line.quantity}</span>
              <button type="button" aria-label={`Increase quantity of ${line.title}`} className="px-3 py-2 disabled:opacity-40" disabled={busy || line.quantity >= max} onClick={() => change.mutate({ variantId: line.variantId, quantity: line.quantity + 1 })}>+</button>
            </div>
          )}
          <p className="text-sm font-medium">{total !== null ? formatPrice(total, money) : '—'}</p>
          <button type="button" className="text-sm underline underline-offset-4" disabled={busy} onClick={() => change.mutate({ variantId: line.variantId, quantity: 0 })}>Remove</button>
        </div>
      </li>
    );
  };

  return (
    <MarketShell title="Cart" intro="Prices and availability below are checked against the shops’ current data every time this page opens.">
      {error ? <Notice kind="error">{error.message}</Notice> : null}
      {summary.hasPriceChange ? (
        <Notice kind="info">
          Some prices changed since you added the items. The totals below use the current prices.{' '}
          <button type="button" className="underline underline-offset-4" disabled={busy} onClick={() => accept.mutate()}>Accept the new prices</button>
        </Notice>
      ) : null}
      {summary.attentionCount > 0 ? <Notice kind="error">{summary.attentionCount === 1 ? 'One item needs' : `${summary.attentionCount} items need`} your attention. They are not included in the total.</Notice> : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-8">
          {summary.groups.map((g) => (
            <section key={g.key} aria-label={g.orgName ?? 'Unavailable items'}>
              <h2 className="text-sm font-semibold">
                {g.orgSlug ? <Link className="underline underline-offset-4" to={`/buy/shops/${g.orgSlug}`}>{g.orgName}</Link> : (g.orgName ?? 'No longer available')}
              </h2>
              <ul className="divide-y divide-gray-200 border-y border-gray-200">{g.lines.map(renderLine)}</ul>
            </section>
          ))}
        </div>

        <aside aria-label="Order summary" className="h-fit space-y-4 border border-gray-200 p-5">
          <h2 className="text-sm font-semibold">Summary</h2>
          <p className="flex justify-between"><span>Subtotal ({summary.purchasableCount} {summary.purchasableCount === 1 ? 'item line' : 'item lines'})</span><span className="font-medium">{formatPrice(summary.subtotalCents, money)}</span></p>
          <p className="text-xs text-gray-600">Shipping and taxes are not calculated yet.</p>
          <Notice kind="info">
            Placing an order is not available yet. Paying online needs a payment provider that has not been connected, so this cart cannot be checked out for now. Your items stay saved here.
          </Notice>
          <button type="button" className="text-sm underline underline-offset-4" disabled={busy} onClick={() => clear.mutate()}>Empty cart</button>
        </aside>
      </div>
    </MarketShell>
  );
}
