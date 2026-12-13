import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt, type StandardSize } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

export function SammiProductPage() {
  const { productId = '' } = useParams();
  const product = usePlatformStore((s) => s.products.find((p) => p.id === productId));
  const categories = usePlatformStore((s) => s.categories);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const addToCart = usePlatformStore((s) => s.addToCart);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<StandardSize | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  if (!product) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="font-display text-4xl font-bold">Товар не найден</h1>
        <p className="mt-3 text-gray-600">Возможно, изделие было снято с публикации.</p>
        <Link to="/buy" className="mt-6 inline-block bg-ink px-6 py-3 text-sm text-paper">
          Вернуться в каталог BUY
        </Link>
      </main>
    );
  }

  const size = selectedSize ?? product.sizes[0] ?? 'M';
  const color = selectedColor ?? product.colors[0]?.name ?? 'Базовый';
  const isFav = favorites.includes(product.id);
  const categoryName = categories.find((c) => c.slug === product.category)?.name ?? 'Каталог';
  const activePhoto = product.photos[Math.min(photoIdx, product.photos.length - 1)] ?? product.photos[0];

  function handleAdd() {
    if (!product) return;
    addToCart({
      productId: product.id,
      title: product.title,
      size,
      color,
      priceKzt: product.priceKzt,
      quantity,
      photo: product.photos[0]?.url ?? '/images/garment-hoodie.jpg',
      manufacturerName: product.manufacturerName,
      manufacturerId: product.manufacturerId,
    });
    setAdded(true);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav aria-label="Навигация по разделу" className="mb-6 text-sm text-gray-600">
        <Link to="/buy" className="hover:text-brand-500">BUY</Link>
        {' / '}
        <Link to={`/buy?category=${product.category}`} className="hover:text-brand-500">{categoryName}</Link>
        {' / '}
        <span className="text-ink">{product.title}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12">
        {/* Multi-angle photo gallery */}
        <section aria-label="Фотографии изделия" className="space-y-3 lg:col-span-6">
          <div className="aspect-[3/4] overflow-hidden border border-gray-200 bg-paper">
            <img
              src={activePhoto?.url}
              alt={`${product.title} — ${activePhoto?.label ?? ''}`}
              {...({ fetchpriority: 'high' } as Record<string, string>)}
              className="h-full w-full object-cover"
            />
          </div>
          {product.photos.length > 1 ? (
            <div className="flex gap-3">
              {product.photos.map((ph, idx) => (
                <button
                  key={`${ph.url}-${idx}`}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  className={`flex items-center gap-2 border p-1.5 text-xs ${
                    idx === photoIdx ? 'border-brand-500 bg-brand-50' : 'border-gray-200 bg-paper'
                  }`}
                >
                  <img src={ph.url} alt="" className="h-14 w-11 object-cover" />
                  <span className="pr-2">{ph.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>

        {/* Details & Purchase */}
        <section className="space-y-6 lg:col-span-6">
          <div className="space-y-2 border-b border-gray-200 pb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-500">
              {product.manufacturerName} · {product.manufacturerCity}
            </p>
            <h1 className="font-display text-4xl font-bold leading-tight">{product.title}</h1>
            <p className="text-2xl font-semibold text-ink">{formatKzt(product.priceKzt)}</p>
          </div>

          <p className="text-sm leading-relaxed text-gray-800">{product.description}</p>

          {/* Color picker */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">
              Цвет: <span className="text-ink">{color}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => { setSelectedColor(c.name); setAdded(false); }}
                  className={`inline-flex items-center gap-2 border px-3.5 py-2 text-sm ${
                    color === c.name ? 'border-brand-500 bg-brand-50 text-brand-600 font-medium' : 'border-gray-200 bg-paper'
                  }`}
                >
                  <span className="h-4 w-4 rounded-full border border-gray-300" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Size picker */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Размер</legend>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={size === sz}
                  onClick={() => { setSelectedSize(sz); setAdded(false); }}
                  className={`min-w-[3rem] border px-4 py-2.5 text-sm font-semibold ${
                    size === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-paper hover:border-ink'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center border border-gray-200 bg-paper">
              <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="px-4 py-3 text-base">−</button>
              <span className="min-w-10 text-center text-sm font-semibold">{quantity}</span>
              <button type="button" onClick={() => setQuantity((q) => Math.min(product.stockCount, q + 1))} className="px-4 py-3 text-base">+</button>
            </div>
            <button
              type="button"
              onClick={handleAdd}
              className="flex-1 bg-brand-500 px-6 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600"
            >
              Добавить в корзину
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              aria-pressed={isFav}
              className={`border px-4 py-3.5 text-sm ${
                isFav ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper hover:border-ink'
              }`}
            >
              {isFav ? '♥ В избранном' : '♡ В избранное'}
            </button>
          </div>

          {added ? (
            <Notice kind="success">
              Добавлено в корзину ({size}, {color}).{' '}
              <Link to="/cart" className="font-semibold text-brand-600 underline underline-offset-4">
                Перейти к оформлению без регистрации →
              </Link>
            </Notice>
          ) : null}

          {/* Fabric, Manufacturer & Delivery details */}
          <div className="space-y-4 border-t border-gray-200 pt-6 text-sm">
            <div className="border border-gray-200 bg-paper p-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Ткань и состав</h2>
              <p className="mt-1.5 font-medium text-ink">{product.fabricComposition}</p>
              <p className="mt-1 text-xs text-gray-600">Уход: {product.fabricCare}</p>
            </div>

            <div className="border border-gray-200 bg-paper p-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Производитель</h2>
              <p className="mt-1.5 font-medium text-ink">{product.manufacturerName}</p>
              <p className="mt-1 text-xs text-gray-600">
                Город: {product.manufacturerCity} · Проверенный партнёр SAMMI · В наличии {product.stockCount} шт.
              </p>
            </div>

            <div className="border border-gray-200 bg-paper p-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Доставка и оплата</h2>
              <ul className="mt-1.5 space-y-1 text-xs text-gray-600">
                <li>• Курьером по Алматы и Астане — 1–2 рабочих дня.</li>
                <li>• По всему Казахстану — 3–5 рабочих дней (бесплатно при заказе от 50 000 ₸).</li>
                <li>• Оплата через Kaspi QR, Kaspi Pay или банковскую карту.</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
