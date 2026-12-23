import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { averageRating, formatKzt } from '@/features/platform/types';

const PILLARS = [
  {
    code: '01 · CREATE',
    title: 'Единое рабочее пространство AI + 3D',
    text: 'Опишите идею текстом или загрузите фото/эскиз, крутите 3D-модель, выбирайте ткани и детали, указывайте точные мерки в см для идеального пошива.',
    to: '/create',
    cta: 'Открыть CREATE',
  },
  {
    code: '02 · BUY',
    title: 'Только реальные товары и продавцы',
    text: 'Никаких выдуманных карточек. Готовые вещи с быстрым выбором размера (XS–XXL), составом ткани, Instagram/TikTok продавца и оплатой через Kaspi.',
    to: '/buy',
    cta: 'Перейти в BUY',
  },
  {
    code: '03 · ATELIER',
    title: 'Прямая связь с действующими ателье',
    text: 'Стоимость пошива рассчитывается после выбора реального ателье-партнёра. Мастер получает ваши точные мерки, 3D-дизайн и отслеживает 7 этапов.',
    to: '/atelier',
    cta: 'Раздел Ателье',
  },
];

export function HomePage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const approvedAteliers = useMemo(
    () => allAteliers.filter((a) => a.verificationStatus === 'approved'),
    [allAteliers],
  );

  const liveProducts = products.slice(0, 4);

  return (
    <main>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-gray-200 bg-milk">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-20">
          <div className="animate-fade-up space-y-7 lg:col-span-6">
            <div className="inline-flex items-center gap-2 border border-brand-500/30 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              Fashion-Tech · CREATE · BUY · ATELIER
            </div>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Ты придумываешь —{' '}
              <span className="italic text-brand-500">SAMMI</span> помогает воплотить.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg">
              Единая Fashion-Tech платформа: создавайте индивидуальную одежду на одном холсте с вращаемой 3D-моделью,
              выбирайте реальную ткань и отправляйте заказ в проверенное ателье — или покупайте готовые вещи в BUY.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/create"
                className="inline-flex min-w-[11rem] items-center justify-center bg-brand-500 px-8 py-4 text-sm font-semibold uppercase tracking-[0.16em] text-paper transition-all hover:bg-brand-600"
              >
                CREATE
              </Link>
              <Link
                to="/buy"
                className="inline-flex min-w-[11rem] items-center justify-center border border-ink bg-transparent px-8 py-4 text-sm font-semibold uppercase tracking-[0.16em] text-ink transition-all hover:bg-ink hover:text-paper"
              >
                BUY
              </Link>
            </div>

            <dl className="grid max-w-lg grid-cols-3 gap-6 border-t border-gray-200 pt-6 text-sm">
              <div>
                <dt className="text-gray-600">Категорий</dt>
                <dd className="mt-1 font-display text-2xl font-bold">{categories.length}</dd>
              </div>
              <div>
                <dt className="text-gray-600">Подключённых ателье</dt>
                <dd className="mt-1 font-display text-2xl font-bold">{approvedAteliers.length}</dd>
              </div>
              <div>
                <dt className="text-gray-600">Товаров в BUY</dt>
                <dd className="mt-1 font-display text-2xl font-bold">{products.length}</dd>
              </div>
            </dl>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative overflow-hidden border border-gray-200 bg-paper">
              <img
                src="/images/hero-model.jpg"
                alt="Модель в минималистичном пальто SAMMI"
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                width={1280}
                height={720}
                className="aspect-[4/3] w-full object-cover object-center lg:aspect-[5/4]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-paper px-5 py-4 text-xs">
                <span className="font-medium uppercase tracking-[0.14em] text-ink">
                  SAMMI Studio Concept
                </span>
                <span className="text-gray-600">
                  CREATE · BUY · ATELIER
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Directions: CREATE · BUY · ATELIER */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {PILLARS.map((item) => (
            <div key={item.code} className="flex flex-col justify-between border border-gray-200 bg-paper p-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">{item.code}</p>
                <h2 className="mt-3 font-display text-2xl font-bold text-ink">{item.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">{item.text}</p>
              </div>
              <Link
                to={item.to}
                className="mt-6 inline-flex items-center text-sm font-semibold text-ink underline underline-offset-4 hover:text-brand-500"
              >
                {item.cta} →
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Real BUY Products (Honest empty state when no sellers have published yet) */}
      <section className="border-y border-gray-200 bg-paper py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-600">
                Раздел BUY
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
                Готовая одежда от реальных продавцов
              </h2>
            </div>
            <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
              Перейти в каталог BUY →
            </Link>
          </div>

          {liveProducts.length === 0 ? (
            <div className="mt-8 border border-gray-200 bg-milk p-8 text-center">
              <p className="font-display text-2xl font-bold text-ink">
                Каталог готов к подключению первых брендов и ателье
              </p>
              <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
                На SAMMI нет выдуманных товаров и фальшивых отзывов. Продавцы и ателье могут самостоятельно
                размещать свои реальные изделия с фотографиями, составом ткани и ссылками на Instagram / TikTok.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link to="/buy" className="bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-brand-500">
                  Разместить товар в BUY
                </Link>
                <Link to="/create" className="border border-brand-500 bg-brand-50 px-6 py-3 text-sm font-semibold text-brand-600">
                  Создать одежду в CREATE
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {liveProducts.map((product) => {
                const isFav = favorites.includes(product.id);
                const rating = averageRating(product.reviews);
                return (
                  <article key={product.id} className="group flex flex-col border border-gray-200 bg-milk">
                    <div className="relative aspect-[3/4] overflow-hidden bg-gray-50">
                      <Link to={`/buy/product/${product.id}`} className="block h-full w-full">
                        <img
                          src={product.photos[0]?.url}
                          alt={product.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(product.id)}
                        aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
                        className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center border bg-paper/90 text-sm ${
                          isFav ? 'border-brand-500 text-brand-500' : 'border-gray-200 text-gray-600'
                        }`}
                      >
                        {isFav ? '♥' : '♡'}
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="text-xs text-gray-600">{product.manufacturerName} · {product.manufacturerCity}</p>
                        <h3 className="mt-1 font-medium text-ink">
                          <Link to={`/buy/product/${product.id}`} className="hover:text-brand-500">{product.title}</Link>
                        </h3>
                        <p className="mt-1 text-xs text-gray-600">
                          {rating ? `★ ${rating} (${product.reviews.length})` : 'Нет отзывов'}
                        </p>
                      </div>
                      <div className="mt-3 border-t border-gray-200 pt-3">
                        <span className="text-base font-semibold">{formatKzt(product.priceKzt)}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Навигация</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Категории одежды</h2>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              to={`/buy?category=${cat.slug}`}
              className="group overflow-hidden border border-gray-200 bg-paper transition-colors hover:border-brand-500"
            >
              <div className="aspect-[4/5] overflow-hidden bg-gray-50">
                <img
                  src={cat.image}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-3.5">
                <h3 className="text-sm font-semibold text-ink group-hover:text-brand-500">{cat.name}</h3>
                <p className="mt-1 line-clamp-1 text-xs text-gray-600">{cat.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
