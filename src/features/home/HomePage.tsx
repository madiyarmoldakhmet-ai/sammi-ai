import { Link } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { averageRating, formatKzt } from '@/features/platform/types';
import { useT } from '@/shared/i18n/i18n';

export function HomePage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const t = useT();
  const liveProducts = products.slice(0, 4);

  return (
    <main>
      {/* Hero Banner: Welcome to SAMMI + 2 clear primary directions (CREATE & BUY) */}
      <section className="relative overflow-hidden border-b border-gray-200 bg-milk">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-20">
          <div className="animate-fade-up space-y-7 lg:col-span-6">
            <p className="inline-flex items-center gap-2 border border-brand-500/30 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              {t('welcome')}
            </p>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              {t('slogan')}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg">
              {t('hero_desc')}
            </p>

            {/* Two Primary Directions: CREATE & BUY */}
            <div className="grid gap-4 pt-2 sm:grid-cols-2">
              <Link
                to="/create"
                className="group flex flex-col justify-between border border-brand-500 bg-brand-500 p-6 text-paper transition-all hover:bg-brand-600"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper/80">
                    {t('concept')}
                  </span>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-wide">{t('create_title')}</h2>
                  <p className="mt-2 text-xs leading-relaxed text-paper/90">
                    {t('create_desc')}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center text-xs font-semibold uppercase tracking-[0.16em]">
                  {t('create_cta')}
                </span>
              </Link>

              <Link
                to="/buy"
                className="group flex flex-col justify-between border border-ink bg-paper p-6 text-ink transition-all hover:bg-ink hover:text-paper"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-600 group-hover:text-paper/70">
                    READY-MADE
                  </span>
                  <h2 className="mt-2 font-display text-3xl font-bold tracking-wide">{t('buy_title')}</h2>
                  <p className="mt-2 text-xs leading-relaxed text-gray-600 group-hover:text-paper/85">
                    {t('buy_desc')}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center text-xs font-semibold uppercase tracking-[0.16em]">
                  {t('buy_cta')}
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
                <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t('ready_clothing')}</h2>
              </div>
              <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
                {t('view_all_catalog')}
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
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">{t('catalog_buy_kicker')}</p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t('categories_title')}</h2>
          </div>
          <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
            {t('go_to_buy')}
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
                  alt={t(`cat_${cat.slug}`)}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-3.5">
                <h3 className="text-sm font-semibold text-ink group-hover:text-brand-500">{t(`cat_${cat.slug}`)}</h3>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
