import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { formatKzt } from '@/features/platform/types';

const AI_STEPS = [
  { num: '01', title: 'Выбор изделия', text: 'Футболка, худи, рубашка, брюки, джинсы, юбка, платье, куртка или пальто.' },
  { num: '02', title: 'Идея текстом для AI', text: 'Опишите силуэт и настроение — AI учтёт конструкцию изделия и покажет его на модели.' },
  { num: '03', title: 'Ткань по оттенкам и детали', text: 'Выбирайте оттенок (например, пурпурный), сравнивайте состав тканей и настраивайте карманы, молнии, воротник и принты.' },
  { num: '04', title: 'Стандартные или свои мерки', text: 'XS–XXL либо индивидуальные параметры (рост, грудь, талия, бёдра, рукав) с сохранением в профиль.' },
  { num: '05', title: 'Превью с разных ракурсов', text: 'Проверьте готовый образ на модели спереди, сзади и сбоку с выбранной тканью.' },
  { num: '06', title: 'Пошив в проверенном ателье', text: 'Узнайте предварительную цену, выберите ателье и отслеживайте 7 статусов заказа.' },
];

const ADVANTAGES = [
  {
    title: 'Реальные ткани, не абстрактные картинки',
    text: 'Каждая ткань в каталоге имеет состав, плотность, оттенок и фактуру — ателье шьёт именно из выбранного материала.',
  },
  {
    title: 'Покупка готовой одежды без регистрации',
    text: 'Раздел BUY доступен сразу: добавляйте вещи от локальных брендов в корзину и оформляйте заказ за минуту.',
  },
  {
    title: 'Проверенные ателье и производители',
    text: 'Каждая мастерская проходит модерацию администратора, публикует портфолио и принимает заказы через единый кабинет.',
  },
  {
    title: 'Прозрачный цикл и интеграция Kaspi',
    text: 'Уникальный номер заказа, 7 понятных этапов от подтверждения до доставки и поддержка Kaspi QR / Kaspi Pay.',
  },
];

export function HomePage() {
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const allAteliers = usePlatformStore((s) => s.ateliers);
  const ateliers = useMemo(() => allAteliers.filter((a) => a.verificationStatus === 'approved'), [allAteliers]);

  const popularProducts = products.filter((p) => p.popular).slice(0, 4);

  return (
    <main>
      {/* 1. Hero banner with model photography & CREATE + BUY primary CTAs */}
      <section className="relative overflow-hidden border-b border-gray-200 bg-milk">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-20">
          <div className="animate-fade-up space-y-7 lg:col-span-6">
            <div className="inline-flex items-center gap-2 border border-brand-500/30 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
              Fashion-Tech Platform · Create + Buy
            </div>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-tight text-ink sm:text-6xl lg:text-7xl">
              Ты придумываешь —{' '}
              <span className="italic text-brand-500">SAMMI</span> помогает воплотить.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-gray-600 sm:text-lg">
              Единая платформа, объединяющая онлайн-магазин дизайнерской одежды и AI-конструктор
              индивидуального пошива. Создавайте собственные вещи, выбирайте реальную ткань,
              указывайте мерки и заказывайте пошив у проверенных ателье.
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
                <dt className="text-gray-600">Проверенных ателье</dt>
                <dd className="mt-1 font-display text-2xl font-bold">{ateliers.length}</dd>
              </div>
              <div>
                <dt className="text-gray-600">Этапов трекинга</dt>
                <dd className="mt-1 font-display text-2xl font-bold">7</dd>
              </div>
            </dl>
          </div>

          <div className="relative lg:col-span-6">
            <div className="relative overflow-hidden border border-gray-200 bg-paper">
              <img
                src="/images/hero-model.jpg"
                alt="Модель в минималистичном пальто SAMMI с фиолетовым акцентом"
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                width={1280}
                height={720}
                className="aspect-[4/3] w-full object-cover object-center lg:aspect-[5/4]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-paper px-5 py-4 text-xs">
                <span className="font-medium uppercase tracking-[0.14em] text-ink">
                  AW / Custom Atelier Look 01
                </span>
                <span className="text-gray-600">
                  Шерсть Super 120s · Индивидуальный крой SAMMI
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Categories strip */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              Раздел BUY
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
              Категории одежды
            </h2>
          </div>
          <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
            Смотреть весь каталог →
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {categories.map((cat) => (
            <Link
              key={cat.slug}
              to={`/buy?category=${cat.slug}`}
              className="group relative overflow-hidden border border-gray-200 bg-paper transition-colors hover:border-brand-500"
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
                <h3 className="text-sm font-semibold text-ink group-hover:text-brand-500">
                  {cat.name}
                </h3>
                <p className="mt-1 line-clamp-1 text-xs text-gray-600">{cat.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Popular Ready-to-Wear Products */}
      <section className="border-y border-gray-200 bg-paper py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-600">
                Готовые изделия
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
                Популярные товары
              </h2>
            </div>
            <Link to="/buy" className="text-sm font-medium underline underline-offset-4 hover:text-brand-500">
              Перейти в магазин BUY →
            </Link>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {popularProducts.map((product) => {
              const isFav = favorites.includes(product.id);
              return (
                <article
                  key={product.id}
                  className="group flex flex-col border border-gray-200 bg-milk transition-colors hover:border-ink"
                >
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
                      aria-pressed={isFav}
                      className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center border bg-paper/90 text-sm transition-colors ${
                        isFav ? 'border-brand-500 text-brand-500' : 'border-gray-200 text-gray-600 hover:border-ink'
                      }`}
                    >
                      {isFav ? '♥' : '♡'}
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-xs text-gray-600">
                        {product.manufacturerName} · {product.manufacturerCity}
                      </p>
                      <h3 className="mt-1 font-medium leading-snug text-ink">
                        <Link to={`/buy/product/${product.id}`} className="hover:text-brand-500">
                          {product.title}
                        </Link>
                      </h3>
                      <p className="mt-1 text-xs text-gray-600">{product.fabricComposition}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-3">
                      <span className="text-base font-semibold">{formatKzt(product.priceKzt)}</span>
                      <div className="flex gap-1">
                        {product.colors.map((c) => (
                          <span
                            key={c.name}
                            title={c.name}
                            className="h-3.5 w-3.5 rounded-full border border-gray-300"
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. AI Capabilities Block (CREATE) */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="overflow-hidden border border-gray-200 bg-paper">
              <img
                src="/images/create-showcase.jpg"
                alt="Индивидуальный дизайн худи Amethyst в AI-конструкторе SAMMI"
                loading="lazy"
                className="aspect-[3/4] w-full object-cover"
              />
              <div className="border-t border-gray-200 p-4 text-xs text-gray-600">
                Пример проекта CREATE: <span className="font-medium text-ink">Худи · Футер Amethyst (#7C3AED) · Молния · Oversize</span>
              </div>
            </div>
          </div>

          <div className="space-y-8 lg:col-span-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
                AI-конструктор одежды CREATE
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold sm:text-5xl">
                От текстовой идеи до пошива за 6 шагов
              </h2>
              <p className="mt-4 text-gray-600">
                SAMMI переводит описание в точную спецификацию изделия, подбирает реальные ткани
                по оттенкам и передаёт техзадание напрямую в проверенное ателье.
              </p>
            </div>

            <ol className="grid gap-4 sm:grid-cols-2">
              {AI_STEPS.map((step) => (
                <li key={step.num} className="border border-gray-200 bg-paper p-5">
                  <span className="font-display text-2xl font-bold text-brand-500">{step.num}</span>
                  <h3 className="mt-2 text-sm font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{step.text}</p>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap gap-4">
              <Link
                to="/create"
                className="inline-flex items-center justify-center bg-brand-500 px-7 py-3.5 text-sm font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-brand-600"
              >
                Открыть AI-конструктор
              </Link>
              <Link
                to="/studio"
                className="inline-flex items-center justify-center border border-gray-300 bg-paper px-7 py-3.5 text-sm font-medium text-ink transition-colors hover:border-ink"
              >
                2D-редактор деталей
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Advantages of SAMMI */}
      <section className="border-t border-gray-200 bg-paper py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              Преимущества SAMMI
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
              Не просто магазин и не просто генератор картинок
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {ADVANTAGES.map((item) => (
              <div key={item.title} className="border border-gray-200 bg-milk p-6">
                <div className="h-1 w-8 bg-brand-500" />
                <h3 className="mt-5 text-base font-semibold leading-snug text-ink">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-gray-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Ecosystem CTA for Ateliers */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 border border-ink bg-ink p-8 text-paper sm:p-12 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-100">
              Для ателье, дизайнеров и производств
            </p>
            <h2 className="font-display text-3xl font-bold sm:text-4xl">
              Подключите своё производство к экосистеме SAMMI
            </h2>
            <p className="text-sm leading-relaxed text-gray-200">
              Получайте готовые заказы с точными характеристиками ткани, деталей и индивидуальных мерок.
              Размещайте портфолио и управляйте статусами пошива в одном кабинете.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              to="/atelier"
              className="inline-flex items-center justify-center bg-brand-500 px-6 py-3.5 text-sm font-semibold text-paper transition-colors hover:bg-brand-600"
            >
              Кабинет ателье
            </Link>
            <Link
              to="/business/apply"
              className="inline-flex items-center justify-center border border-paper/40 px-6 py-3.5 text-sm font-medium text-paper transition-colors hover:bg-paper hover:text-ink"
            >
              Подать заявку
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
