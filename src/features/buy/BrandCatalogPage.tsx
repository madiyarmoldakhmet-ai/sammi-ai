import { Link, useParams } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt } from '@/features/platform/types';

export function BrandCatalogPage() {
  const { brandId = '' } = useParams();
  const brand = usePlatformStore((s) => s.brands.find((b) => b.id === brandId));
  const products = usePlatformStore((s) => s.products);
  const cart = usePlatformStore((s) => s.cart);
  const addToCart = usePlatformStore((s) => s.addToCart);
  const removeFromCart = usePlatformStore((s) => s.removeFromCart);

  if (!brand) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold">Магазин не найден</h1>
        <p className="mt-2 text-sm text-gray-600">Возможно, бренд ещё не активирован владельцем SAMMI.</p>
        <Link to="/buy" className="mt-6 inline-block bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper">
          Вернуться в BUY
        </Link>
      </main>
    );
  }

  const brandProducts = products.filter(
    (p) =>
      p.manufacturerId === brand.id ||
      p.manufacturerId === brand.ownerContact ||
      p.manufacturerName.trim().toLowerCase() === brand.name.trim().toLowerCase(),
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav className="mb-6 text-xs text-gray-600">
        <Link to="/buy" className="hover:text-brand-500">BUY</Link> / <span className="text-ink font-medium">{brand.name}</span>
      </nav>

      <section className="grid gap-8 border border-gray-200 bg-paper p-6 sm:p-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center gap-4">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt={brand.name} className="h-16 w-16 rounded-full border border-gray-200 object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ink font-display text-xl font-bold text-paper">
                {brand.name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-500">
                Партнёр SAMMI · Код {brand.partnerCode}
              </p>
              <h1 className="font-display text-3xl font-bold sm:text-4xl">{brand.name}</h1>
              <p className="text-xs text-gray-600">{brand.city}{brand.address ? ` · ${brand.address}` : ''}</p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-gray-700">{brand.description || 'Официальный магазин-партнёр SAMMI.'}</p>
          <div className="flex flex-wrap gap-3 text-xs font-medium">
            {brand.contactPhone ? <span className="border border-gray-200 bg-milk px-3 py-1.5">Тел: {brand.contactPhone}</span> : null}
            {brand.instagramUrl ? <a href={brand.instagramUrl} target="_blank" rel="noreferrer" className="border border-brand-500/40 bg-brand-50 px-3 py-1.5 text-brand-600 hover:underline">Instagram ↗</a> : null}
            {brand.tiktokUrl ? <a href={brand.tiktokUrl} target="_blank" rel="noreferrer" className="border border-gray-200 bg-milk px-3 py-1.5 hover:border-ink">TikTok ↗</a> : null}
            {brand.twoGisUrl ? <a href={brand.twoGisUrl} target="_blank" rel="noreferrer" className="border border-emerald-500/40 bg-emerald-50 px-3 py-1.5 text-emerald-800 hover:underline">2GIS на карте ↗</a> : null}
            {brand.videoUrl ? <a href={brand.videoUrl} target="_blank" rel="noreferrer" className="border border-gray-200 bg-milk px-3 py-1.5 hover:border-ink">Видео бренда ↗</a> : null}
          </div>
        </div>
        {brand.coverUrl ? (
          <div className="lg:col-span-5">
            <img src={brand.coverUrl} alt={brand.name} className="aspect-[16/10] w-full border border-gray-200 object-cover" />
          </div>
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">Каталог бренда ({brandProducts.length})</h2>
        {brandProducts.length === 0 ? (
          <div className="mt-4 border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
            Бренд ещё не загрузил товары в свой каталог.
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {brandProducts.map((p) => {
              const inCart = cart.find((c) => c.productId === p.id);
              return (
                <article key={p.id} className="flex flex-col border border-gray-200 bg-paper">
                  <div className="relative aspect-[3/4] overflow-hidden bg-gray-50">
                    <Link to={`/buy/product/${p.id}`} className="block h-full w-full">
                      <img src={p.photos[0]?.url} alt={p.title} className="h-full w-full object-cover" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (inCart) removeFromCart(inCart.key);
                        else
                          addToCart({
                            productId: p.id,
                            title: p.title,
                            size: p.sizes[0] ?? 'M',
                            color: p.colors[0]?.name ?? 'Как на фото',
                            priceKzt: p.priceKzt,
                            quantity: 1,
                            photo: p.photos[0]?.url ?? '/images/garment-hoodie.jpg',
                            manufacturerName: p.manufacturerName,
                            manufacturerId: p.manufacturerId,
                            kaspiPhone: p.kaspiPhone ?? brand.kaspiPhone,
                            kaspiQrDataUrl: p.kaspiQrDataUrl ?? brand.kaspiQrDataUrl,
                          });
                      }}
                      className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-paper/95 text-lg shadow-sm"
                    >
                      {inCart ? '❤️' : '🤍'}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="font-semibold text-ink">
                        <Link to={`/buy/product/${p.id}`} className="hover:text-brand-500">{p.title}</Link>
                      </h3>
                      <p className="mt-1 text-xs text-gray-600">Размеры: {p.sizes.join(', ')}</p>
                    </div>
                    <p className="mt-3 border-t border-gray-100 pt-2.5 text-base font-bold">{formatKzt(p.priceKzt)}</p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
