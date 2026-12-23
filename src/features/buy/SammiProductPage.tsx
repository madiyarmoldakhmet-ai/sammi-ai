import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { averageRating, formatKzt, type StandardSize } from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

export function SammiProductPage() {
  const { productId = '' } = useParams();
  const product = usePlatformStore((s) => s.products.find((p) => p.id === productId));
  const categories = usePlatformStore((s) => s.categories);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const addToCart = usePlatformStore((s) => s.addToCart);
  const addProductReview = usePlatformStore((s) => s.addProductReview);

  const [selectedSize, setSelectedSize] = useState<StandardSize | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [added, setAdded] = useState(false);

  // Real buyer review form
  const [revAuthor, setRevAuthor] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');

  if (!product) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="font-display text-4xl font-bold">Товар не найден</h1>
        <p className="mt-3 text-gray-600">Возможно, изделие ещё не опубликовано или снято продавцом.</p>
        <Link to="/buy" className="mt-6 inline-block bg-ink px-6 py-3 text-sm text-paper">
          Вернуться в BUY
        </Link>
      </main>
    );
  }

  const size = selectedSize ?? product.sizes[0] ?? 'M';
  const isFav = favorites.includes(product.id);
  const categoryName = categories.find((c) => c.slug === product.category)?.name ?? 'Каталог';
  const avg = averageRating(product.reviews);

  function handleAddToCart() {
    if (!product) return;
    addToCart({
      productId: product.id,
      title: product.title,
      size,
      color: product.colors[0]?.name ?? 'Как на фото',
      priceKzt: product.priceKzt,
      quantity: 1,
      photo: product.photos[0]?.url ?? '/images/garment-hoodie.jpg',
      manufacturerName: product.manufacturerName,
      manufacturerId: product.manufacturerId,
      kaspiPhone: product.kaspiPhone,
      kaspiQrDataUrl: product.kaspiQrDataUrl,
    });
    setAdded(true);
  }

  function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!product || !revAuthor.trim() || !revComment.trim()) return;
    addProductReview(product.id, revAuthor, revRating, revComment);
    setRevAuthor('');
    setRevComment('');
    setRevRating(5);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav aria-label="Навигация" className="mb-6 text-sm text-gray-600">
        <Link to="/buy" className="hover:text-brand-500">BUY</Link>
        {' / '}
        <Link to={`/buy?category=${product.category}`} className="hover:text-brand-500">{categoryName}</Link>
        {' / '}
        <span className="text-ink">{product.title}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-6">
          <div className="aspect-[3/4] overflow-hidden border border-gray-200 bg-paper">
            <img
              src={product.photos[activePhotoIdx]?.url ?? product.photos[0]?.url}
              alt={product.title}
              {...({ fetchpriority: 'high' } as Record<string, string>)}
              className="h-full w-full object-cover"
            />
          </div>
          {product.photos.length > 1 ? (
            <div className="grid grid-cols-4 gap-2">
              {product.photos.map((ph, idx) => (
                <button
                  key={`${ph.url}-${idx}`}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`aspect-square overflow-hidden border ${
                    activePhotoIdx === idx ? 'border-brand-500 ring-1 ring-brand-500' : 'border-gray-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={ph.url} alt={ph.label || `${product.title} ${idx + 1}`} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="space-y-6 lg:col-span-6">
          <div className="space-y-2 border-b border-gray-200 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
              <span className="font-semibold uppercase tracking-[0.14em] text-brand-500">
                {product.manufacturerName} · {product.manufacturerCity}
              </span>
              <span>
                {avg
                  ? `★ ${avg} (${product.reviews.length} ${
                      product.reviews.length % 10 === 1 && product.reviews.length % 100 !== 11
                        ? 'отзыв'
                        : product.reviews.length % 10 >= 2 && product.reviews.length % 10 <= 4 && (product.reviews.length % 100 < 10 || product.reviews.length % 100 >= 20)
                          ? 'отзыва'
                          : 'отзывов'
                    })`
                  : 'Пока нет отзывов'}
              </span>
            </div>
            <h1 className="font-display text-4xl font-bold leading-tight">{product.title}</h1>
            <p className="text-2xl font-bold text-ink">{formatKzt(product.priceKzt)}</p>
          </div>

          <p className="text-sm leading-relaxed text-gray-800">{product.description}</p>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wider text-gray-600">Выберите размер</legend>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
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

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleAddToCart}
              className="flex-1 bg-brand-500 px-6 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper hover:bg-brand-600"
            >
              Купить · {formatKzt(product.priceKzt)}
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              className={`border px-4 py-3.5 text-sm ${isFav ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
            >
              {isFav ? '♥' : '♡'}
            </button>
          </div>

          {added ? (
            <Notice kind="success">
              Товар добавлен в корзину (размер {size}).{' '}
              <Link to="/cart" className="font-semibold text-brand-600 underline underline-offset-4">
                Перейти к вводу телефона и оплате через Kaspi →
              </Link>
            </Notice>
          ) : null}

          <div className="space-y-3 border-t border-gray-200 pt-5 text-sm">
            <div className="border border-gray-200 bg-paper p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Состав ткани</p>
              <p className="mt-1 font-medium">{product.fabricComposition}</p>
            </div>

            <div className="border border-gray-200 bg-paper p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">Продавец</p>
              <p className="mt-1 font-medium">{product.manufacturerName} ({product.manufacturerCity})</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {product.instagramUrl ? (
                  <a href={product.instagramUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">
                    Instagram продавца ↗
                  </a>
                ) : null}
                {product.tiktokUrl ? (
                  <a href={product.tiktokUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">
                    TikTok продавца ↗
                  </a>
                ) : null}
                {!product.instagramUrl && !product.tiktokUrl ? (
                  <span className="text-gray-600">Соцсети не указаны продавцом</span>
                ) : null}
              </div>
            </div>
          </div>

          {/* Real Reviews */}
          <div className="space-y-4 border-t border-gray-200 pt-5">
            <h2 className="font-display text-2xl font-bold">Отзывы покупателей ({product.reviews.length})</h2>
            {product.reviews.length === 0 ? (
              <p className="text-xs text-gray-600">Реальных отзывов пока нет. Оставьте первый отзыв ниже.</p>
            ) : (
              <ul className="space-y-3">
                {product.reviews.map((r) => (
                  <li key={r.id} className="border border-gray-200 bg-paper p-3.5 text-sm">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{r.author}</span>
                      <span className="text-brand-600">{'★'.repeat(r.rating)}</span>
                    </div>
                    <p className="mt-1 text-xs text-gray-800">{r.comment}</p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleSubmitReview} className="space-y-2.5 border border-gray-200 bg-paper p-4 text-xs">
              <p className="font-semibold">Оставить отзыв</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input required placeholder="Ваше имя" value={revAuthor} onChange={(e) => setRevAuthor(e.target.value)} className="border border-gray-200 bg-milk px-3 py-2" />
                <select value={revRating} onChange={(e) => setRevRating(Number(e.target.value))} className="border border-gray-200 bg-milk px-3 py-2">
                  {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>Оценка: {n} ★</option>)}
                </select>
              </div>
              <textarea required rows={2} placeholder="Ваш честный отзыв о качестве и посадке" value={revComment} onChange={(e) => setRevComment(e.target.value)} className="w-full border border-gray-200 bg-milk px-3 py-2" />
              <button type="submit" className="bg-ink px-4 py-2 font-semibold text-paper hover:bg-brand-500">
                Опубликовать отзыв
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
