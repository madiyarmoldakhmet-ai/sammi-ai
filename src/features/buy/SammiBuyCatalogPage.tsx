import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePlatformStore } from '@/features/platform/platformStore';
import { STANDARD_SIZES, formatKzt, type BuyCategorySlug, type StandardSize } from '@/features/platform/types';

type SortOption = 'popular' | 'newest' | 'price_asc' | 'price_desc';

export function SammiBuyCatalogPage() {
  const [params, setParams] = useSearchParams();
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);

  const selectedCategory = (params.get('category') as BuyCategorySlug | null) ?? null;
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [selectedSize, setSelectedSize] = useState<StandardSize | ''>('');
  const [selectedColor, setSelectedColor] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<SortOption>('popular');

  const allColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      for (const c of p.colors) map.set(c.name, c.hex);
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minPrice.trim() ? Number(minPrice) : null;
    const max = maxPrice.trim() ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (selectedSize && !p.sizes.includes(selectedSize)) return false;
      if (selectedColor && !p.colors.some((c) => c.name === selectedColor)) return false;
      if (min !== null && Number.isFinite(min) && p.priceKzt < min) return false;
      if (max !== null && Number.isFinite(max) && p.priceKzt > max) return false;
      if (q) {
        const hay = `${p.title} ${p.description} ${p.fabricComposition} ${p.manufacturerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === 'price_asc') return a.priceKzt - b.priceKzt;
      if (sort === 'price_desc') return b.priceKzt - a.priceKzt;
      if (sort === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return Number(b.popular) - Number(a.popular);
    });
  }, [products, selectedCategory, selectedSize, selectedColor, minPrice, maxPrice, search, sort]);

  function setCategory(slug: BuyCategorySlug | null) {
    const next = new URLSearchParams(params);
    if (slug) next.set('category', slug);
    else next.delete('category');
    setParams(next);
  }

  function resetFilters() {
    setSearch('');
    setSelectedSize('');
    setSelectedColor('');
    setMinPrice('');
    setMaxPrice('');
    setSort('popular');
    setParams({});
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            SAMMI BUY · Готовые коллекции
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Магазин одежды</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">
            Готовые изделия от проверенных дизайнеров, ателье и производителей. Покупка доступна без обязательной регистрации.
          </p>
        </div>
        <Link
          to="/create"
          className="border border-brand-500 bg-brand-50 px-5 py-2.5 text-sm font-semibold text-brand-600 transition-colors hover:bg-brand-500 hover:text-paper"
        >
          Не нашли нужное? Создать в CREATE →
        </Link>
      </div>

      {/* Search & Sort bar */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="buy-search" className="sr-only">Поиск одежды</label>
          <input
            id="buy-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию, ткани или производителю…"
            className="w-full border border-gray-200 bg-paper px-4 py-3 text-sm outline-none focus:border-ink"
          />
        </div>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-gray-600">Сортировка:</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="border border-gray-200 bg-paper px-3.5 py-3 text-sm outline-none focus:border-ink"
          >
            <option value="popular">По популярности</option>
            <option value="newest">Сначала новинки</option>
            <option value="price_asc">Сначала дешевле</option>
            <option value="price_desc">Сначала дороже</option>
          </select>
        </label>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[17rem_1fr]">
        {/* Sidebar Filters */}
        <aside aria-label="Фильтры каталога" className="space-y-6 border border-gray-200 bg-paper p-5 h-fit">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Категории</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => setCategory(null)}
                  className={`w-full py-1 text-left transition-colors ${
                    selectedCategory === null ? 'font-semibold text-brand-600' : 'text-gray-800 hover:text-brand-500'
                  }`}
                >
                  Все категории ({products.length})
                </button>
              </li>
              {categories.map((cat) => {
                const count = products.filter((p) => p.category === cat.slug).length;
                return (
                  <li key={cat.slug}>
                    <button
                      type="button"
                      onClick={() => setCategory(cat.slug)}
                      className={`flex w-full items-center justify-between py-1 text-left transition-colors ${
                        selectedCategory === cat.slug ? 'font-semibold text-brand-600' : 'text-gray-800 hover:text-brand-500'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span className="text-xs text-gray-400">{count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Размер</h2>
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {STANDARD_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSize((prev) => (prev === sz ? '' : sz))}
                  className={`border py-1.5 text-xs font-medium ${
                    selectedSize === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk hover:border-ink'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Цвет</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {allColors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedColor((prev) => (prev === c.name ? '' : c.name))}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs ${
                    selectedColor === c.name ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-milk'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full border border-gray-300" style={{ backgroundColor: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Цена (₸)</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="numeric"
                placeholder="От"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="border border-gray-200 bg-milk px-2.5 py-2 text-xs outline-none focus:border-ink"
              />
              <input
                type="number"
                inputMode="numeric"
                placeholder="До"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="border border-gray-200 bg-milk px-2.5 py-2 text-xs outline-none focus:border-ink"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="w-full border border-gray-200 py-2 text-xs font-medium text-gray-600 hover:border-ink hover:text-ink"
          >
            Сбросить фильтры
          </button>
        </aside>

        {/* Product Grid */}
        <section>
          <div className="mb-4 flex items-center justify-between text-sm text-gray-600">
            <span>Найдено изделий: <strong className="text-ink">{filtered.length}</strong></span>
          </div>

          {filtered.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-12 text-center">
              <p className="font-medium text-ink">По заданным фильтрам ничего не найдено.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-3 text-sm text-brand-600 underline underline-offset-4"
              >
                Показать весь каталог
              </button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((product) => {
                const isFav = favorites.includes(product.id);
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col border border-gray-200 bg-paper transition-colors hover:border-ink"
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
                        className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center border bg-paper/90 text-sm ${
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
                        <h3 className="mt-1 font-medium text-ink">
                          <Link to={`/buy/product/${product.id}`} className="hover:text-brand-500">
                            {product.title}
                          </Link>
                        </h3>
                        <p className="mt-1 text-xs text-gray-600">{product.fabricComposition}</p>
                      </div>

                      <div className="mt-4 space-y-3 border-t border-gray-100 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-base font-semibold">{formatKzt(product.priceKzt)}</span>
                          <span className="text-xs text-gray-600">Размеры: {product.sizes.join(', ')}</span>
                        </div>
                        <Link
                          to={`/buy/product/${product.id}`}
                          className="block w-full border border-ink py-2.5 text-center text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:bg-ink hover:text-paper"
                        >
                          Подробнее
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
