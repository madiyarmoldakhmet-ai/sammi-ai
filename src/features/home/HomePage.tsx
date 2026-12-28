import { Link } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { averageRating, formatKzt } from '@/features/platform/types';

export function HomePage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const liveProducts = products.slice(0, 4);

  return (
    <main>
      {/* Hero Banner: Welcome to SAMMI + 2 clear primary directions (CREATE & BUY) */}
      <section className="relative overflow-hidden border-b border-gray-200 bg-milk">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-20">
          <div className="animate-fade-up space-y-7 lg:col-span-6">
            <p className="inline-flex items-center gap-2 border border-brand-500/30 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              Добро пожаловать в SAMMI
            </p>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Ты придумываешь —{' '}
              <span className="italic text-brand-500">SAMMI</span> воплощает.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg">
              Два простых направления в одном месте: создайте собственную одежду с AI по вашим точным параметрам и
              закажите пошив — или купите готовые изделия без регистрации.
            </p>

            {/* Two Primary Directions: CREATE & BUY */}
            <div className="grid gap-4 pt-2 sm:grid-cols-2">
              <Link
                to="/create"
                className="group flex flex-col justify-between border border-brand-500 bg-brand-500 p-6 text-paper transition-all hover:bg-brand-600"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper/80">
                    Направление 01
                  </span>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-wide">CREATE</h2>
                  <p className="mt-2 text-xs leading-relaxed text-paper/90">
                    Создать собственную одежду с AI, примерить на 3D-манекене и заказать пошив в ателье.
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center text-xs font-semibold uppercase tracking-[0.16em]">
                  Начать создание →
                </span>
              </Link>

              <Link
                to="/buy"
                className="group flex flex-col justify-between border border-ink bg-paper p-6 text-ink transition-all hover:bg-ink hover:text-paper"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-600 group-hover:text-paper/70">
                    Направление 02
                  </span>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-wide">BUY</h2>
                  <p className="mt-2 text-xs leading-relaxed text-gray-600 group-hover:text-paper/85">
                    Купить готовую одежду от реальных брендов и мастеров. Без обязательной регистрации.
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center text-xs font-semibold uppercase tracking-[0.16em]">
                  Открыть каталог →
                </span>
              </Link>
            </div>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative overflow-hidden border border-gray-200 bg-paper">
              <img
                src="/images/hero-model.jpg"
                alt="SAMMI Fashion-Tech"
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                width={1280}
                height={720}
                className="aspect-[4/3] w-full object-cover object-center lg:aspect-[5/4]"
              />
              <div className="flex items-center justify-between border-t border-gray-200 bg-paper px-5 py-4 text-xs">
                <span className="font-semibold uppercase tracking-[0.18em] text-ink">SAMMI Atelier House</span>
                <span className="text-gray-600">CREATE · BUY</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Real BUY Products (only when real products exist) */}
      {liveProducts.length > 0 ? (
        <section className="border-b border-gray-200 bg-paper py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">BUY</p>
                <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Готовая одежда</h2>
              </div>
              <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
                Смотреть весь каталог →
              </Link>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {liveProducts.map((product) => {
                const rating = averageRating(product.reviews);
                return (
                  <article key={product.id} className="group flex flex-col border border-gray-200 bg-milk">
                    <Link to={`/buy/product/${product.id}`} className="block aspect-[3/4] overflow-hidden bg-gray-50">
                      <img
                        src={product.photos[0]?.url}
                        alt={product.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </Link>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <p className="text-xs text-gray-600">{product.manufacturerName}</p>
                        <h3 className="mt-1 font-medium text-ink">
                          <Link to={`/buy/product/${product.id}`} className="hover:text-brand-500">{product.title}</Link>
                        </h3>
                        {rating ? <p className="mt-1 text-xs text-gray-600">★ {rating}</p> : null}
                      </div>
                      <p className="mt-3 border-t border-gray-200 pt-3 text-base font-semibold">
                        {formatKzt(product.priceKzt)}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Каталог BUY</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Категории одежды</h2>
          </div>
          <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
            Перейти в BUY →
          </Link>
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
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
