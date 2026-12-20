import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  canPublishToBuy,
  getEffectiveUserRole,
  usePlatformStore,
} from '@/features/platform/platformStore';
import {
  SAMMI_OWNER_EMAIL,
  STANDARD_SIZES,
  averageRating,
  formatKzt,
  type BuyCategorySlug,
  type StandardSize,
} from '@/features/platform/types';
import { Notice } from '@/shared/ui/ui';

type SortOption = 'newest' | 'price_asc' | 'price_desc';

export function SammiBuyCatalogPage() {
  const [params, setParams] = useSearchParams();
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const users = usePlatformStore((s) => s.users);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const sellerPublishProduct = usePlatformStore((s) => s.sellerPublishProduct);
  const currentRole = getEffectiveUserRole(registeredUser, users);
  const canPublish = canPublishToBuy(currentRole);

  const selectedCategory = (params.get('category') as BuyCategorySlug | null) ?? null;
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [selectedSize, setSelectedSize] = useState<StandardSize | ''>('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [showPublishForm, setShowPublishForm] = useState(false);

  // Seller self-publish form state (real products only!)
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BuyCategorySlug>('hoodies');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [composition, setComposition] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [sellerCity, setSellerCity] = useState('Алматы');
  const [kaspiPhone, setKaspiPhone] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [sizes, setSizes] = useState<StandardSize[]>(['S', 'M', 'L']);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [kaspiQrDataUrl, setKaspiQrDataUrl] = useState<string>('');
  const [publishNotice, setPublishNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const min = minPrice.trim() ? Number(minPrice) : null;
    const max = maxPrice.trim() ? Number(maxPrice) : null;

    const list = products.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (selectedSize && !p.sizes.includes(selectedSize)) return false;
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
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [products, selectedCategory, selectedSize, minPrice, maxPrice, search, sort]);

  function setCategoryFilter(slug: BuyCategorySlug | null) {
    const next = new URLSearchParams(params);
    if (slug) next.set('category', slug);
    else next.delete('category');
    setParams(next);
  }

  function handleFileRead(e: ChangeEvent<HTMLInputElement>, setter: (v: string) => void) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function toggleSizeOption(sz: StandardSize) {
    setSizes((prev) => (prev.includes(sz) ? prev.filter((x) => x !== sz) : [...prev, sz]));
  }

  function handlePublish(e: FormEvent) {
    e.preventDefault();
    const priceKzt = Number(price);
    if (!title.trim() || !sellerName.trim() || !Number.isFinite(priceKzt) || priceKzt <= 0) return;
    sellerPublishProduct({
      title: title.trim(),
      category,
      priceKzt,
      description: description.trim() || 'Реальное изделие от партнёра SAMMI.',
      fabricComposition: composition.trim() || 'Уточняйте у продавца',
      fabricCare: 'По рекомендациям на ярлыке.',
      manufacturerId: `seller-${Date.now().toString(36)}`,
      manufacturerName: sellerName.trim(),
      manufacturerCity: sellerCity.trim() || 'Алматы',
      kaspiPhone: kaspiPhone.trim() || undefined,
      kaspiQrDataUrl: kaspiQrDataUrl || undefined,
      instagramUrl: instagramUrl.trim() || undefined,
      tiktokUrl: tiktokUrl.trim() || undefined,
      sizes: sizes.length > 0 ? sizes : ['M'],
      colors: [{ name: 'Как на фото', hex: '#18181B' }],
      photos: [
        {
          url: photoDataUrl || categories.find((c) => c.slug === category)?.image || '/images/garment-coat.jpg',
          label: 'Основное фото',
        },
      ],
      popular: false,
      inStock: true,
      stockCount: 10,
    });
    setPublishNotice(`Товар «${title.trim()}» опубликован в каталоге BUY.`);
    setTitle('');
    setPrice('');
    setDescription('');
    setComposition('');
    setPhotoDataUrl('');
    setKaspiQrDataUrl('');
    setShowPublishForm(false);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            SAMMI BUY · Настоящие товары
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">Магазин одежды</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600">
            Только реальные товары от подключённых продавцов и ателье. Покупка доступна без регистрации с оплатой через Kaspi.
          </p>
        </div>
        {canPublish ? (
          <button
            type="button"
            onClick={() => setShowPublishForm((v) => !v)}
            className="bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-brand-500"
          >
            {showPublishForm ? 'Скрыть форму публикации' : '+ Разместить товар в BUY'}
          </button>
        ) : (
          <div className="max-w-sm border border-gray-200 bg-paper px-4 py-2.5 text-xs text-gray-600">
            Размещать товары могут партнёры SAMMI (ателье и бренды). Для получения прав напишите на{' '}
            <a href={`mailto:${SAMMI_OWNER_EMAIL}`} className="font-semibold text-brand-600 underline">
              {SAMMI_OWNER_EMAIL}
            </a>
            .
          </div>
        )}
      </div>

      {publishNotice ? <div className="mt-5"><Notice kind="success">{publishNotice}</Notice></div> : null}

      {/* Seller self-publishing drawer (only visible for approved partners / sellers / owner!) */}
      {canPublish && showPublishForm ? (
        <form onSubmit={handlePublish} className="mt-6 space-y-4 border border-gray-200 bg-paper p-6 text-sm">
          <h2 className="font-display text-2xl font-bold">Размещение реального товара</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-title" className="block font-medium">Название товара *</label>
              <input id="sp-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Пальто шерстяное прямое" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="sp-cat" className="block font-medium">Категория *</label>
              <select id="sp-cat" value={category} onChange={(e) => setCategory(e.target.value as BuyCategorySlug)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2">
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sp-price" className="block font-medium">Цена (₸) *</label>
              <input id="sp-price" type="number" min={100} required value={price} onChange={(e) => setPrice(e.target.value)} placeholder="35000" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-desc" className="block font-medium">Подробное описание</label>
              <textarea id="sp-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="sp-comp" className="block font-medium">Состав ткани</label>
                <input id="sp-comp" value={composition} onChange={(e) => setComposition(e.target.value)} placeholder="100% хлопок / 80% шерсть, 20% кашемир" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
              </div>
              <div>
                <p className="font-medium">Доступные размеры</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {STANDARD_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleSizeOption(sz)}
                      className={`border px-3 py-1 text-xs font-semibold ${sizes.includes(sz) ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="sp-seller" className="block font-medium">Название продавца / ателье *</label>
              <input id="sp-seller" required value={sellerName} onChange={(e) => setSellerName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="sp-city" className="block font-medium">Город</label>
              <input id="sp-city" value={sellerCity} onChange={(e) => setSellerCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="sp-kaspi" className="block font-medium">Номер Kaspi получателя</label>
              <input id="sp-kaspi" type="tel" value={kaspiPhone} onChange={(e) => setKaspiPhone(e.target.value)} placeholder="+7 (701) ..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="sp-ig" className="block font-medium">Instagram продавца</label>
              <input id="sp-ig" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-tt" className="block font-medium">TikTok продавца</label>
              <input id="sp-tt" type="url" value={tiktokUrl} onChange={(e) => setTiktokUrl(e.target.value)} placeholder="https://tiktok.com/@..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
            </div>
            <div>
              <label htmlFor="sp-photo" className="block font-medium">Фотография товара</label>
              <input id="sp-photo" type="file" accept="image/*" onChange={(e) => handleFileRead(e, setPhotoDataUrl)} className="mt-1 w-full text-xs" />
            </div>
            <div>
              <label htmlFor="sp-qr" className="block font-medium">Изображение Kaspi QR (опционально)</label>
              <input id="sp-qr" type="file" accept="image/*" onChange={(e) => handleFileRead(e, setKaspiQrDataUrl)} className="mt-1 w-full text-xs" />
            </div>
          </div>

          <button type="submit" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
            Опубликовать товар в BUY
          </button>
        </form>
      ) : null}

      {/* Search & Sort */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по названию, ткани или продавцу…"
          className="min-w-[220px] flex-1 border border-gray-200 bg-paper px-4 py-3 text-sm outline-none focus:border-ink"
        />
        <select
          aria-label="Сортировка"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          className="border border-gray-200 bg-paper px-3.5 py-3 text-sm"
        >
          <option value="newest">Сначала новые</option>
          <option value="price_asc">Сначала дешевле</option>
          <option value="price_desc">Сначала дороже</option>
        </select>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[16rem_1fr]">
        <aside aria-label="Фильтры" className="h-fit space-y-5 border border-gray-200 bg-paper p-5">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Категории</h2>
            <ul className="mt-2.5 space-y-1 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className={selectedCategory === null ? 'font-semibold text-brand-600' : 'text-gray-800 hover:text-brand-500'}
                >
                  Все ({products.length})
                </button>
              </li>
              {categories.map((cat) => (
                <li key={cat.slug}>
                  <button
                    type="button"
                    onClick={() => setCategoryFilter(cat.slug)}
                    className={`flex w-full justify-between py-0.5 text-left ${
                      selectedCategory === cat.slug ? 'font-semibold text-brand-600' : 'text-gray-800 hover:text-brand-500'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className="text-xs text-gray-400">
                      {products.filter((p) => p.category === cat.slug).length}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Размер</h2>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {STANDARD_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSize((prev) => (prev === sz ? '' : sz))}
                  className={`border py-1 text-xs font-medium ${selectedSize === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Цена (₸)</h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input type="number" placeholder="От" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="border border-gray-200 bg-milk px-2 py-1.5 text-xs" />
              <input type="number" placeholder="До" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="border border-gray-200 bg-milk px-2 py-1.5 text-xs" />
            </div>
          </div>
        </aside>

        <section>
          {products.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-12 text-center">
              <h2 className="font-display text-3xl font-bold text-ink">В каталоге пока нет опубликованных товаров</h2>
              <p className="mx-auto mt-3 max-w-lg text-sm text-gray-600">
                Мы не добавляем фальшивые товары и выдуманных продавцов. Нажмите «+ Разместить товар (для продавцов)» выше, чтобы опубликовать реальное изделие с фото, ценой, реквизитами Kaspi и ссылками на Instagram / TikTok.
              </p>
              <button
                type="button"
                onClick={() => setShowPublishForm(true)}
                className="mt-6 bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600"
              >
                + Разместить первый реальный товар
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              По выбранным фильтрам товаров нет.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => {
                const isFav = favorites.includes(p.id);
                const rating = averageRating(p.reviews);
                return (
                  <article key={p.id} className="group flex flex-col border border-gray-200 bg-paper transition-shadow hover:shadow-md">
                    <div className="relative aspect-[3/4] overflow-hidden bg-gray-50">
                      <Link to={`/buy/product/${p.id}`} className="block h-full w-full">
                        <img src={p.photos[0]?.url} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(p.id)}
                        className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center border bg-paper/90 text-sm ${
                          isFav ? 'border-brand-500 text-brand-500' : 'border-gray-200 text-gray-600'
                        }`}
                      >
                        {isFav ? '♥' : '♡'}
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-gray-600">
                          <span>{p.manufacturerName}</span>
                          <span>{rating ? `★ ${rating} (${p.reviews.length})` : 'Нет отзывов'}</span>
                        </div>
                        <h3 className="font-semibold text-ink">
                          <Link to={`/buy/product/${p.id}`} className="hover:text-brand-500">{p.title}</Link>
                        </h3>
                        <p className="text-xs text-gray-600">{p.fabricComposition}</p>
                        <p className="text-xs text-gray-600">Размеры: {p.sizes.join(', ')}</p>
                      </div>
                      <div className="mt-4 space-y-2.5 border-t border-gray-100 pt-3">
                        <p className="text-lg font-bold text-ink">{formatKzt(p.priceKzt)}</p>
                        <Link
                          to={`/buy/product/${p.id}`}
                          className="block w-full bg-brand-500 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600"
                        >
                          Купить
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
