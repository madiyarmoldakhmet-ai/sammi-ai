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
import { uploadSammiImage } from '@/shared/lib/imageUpload';
import { Notice } from '@/shared/ui/ui';

type SortOption = 'newest' | 'price_asc' | 'price_desc';

export function SammiBuyCatalogPage() {
  const [params, setParams] = useSearchParams();
  const categories = usePlatformStore((s) => s.categories);
  const products = usePlatformStore((s) => s.products);
  const brands = usePlatformStore((s) => s.brands);
  const cart = usePlatformStore((s) => s.cart);
  const addToCart = usePlatformStore((s) => s.addToCart);
  const updateCartQty = usePlatformStore((s) => s.updateCartQty);
  const removeFromCart = usePlatformStore((s) => s.removeFromCart);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const users = usePlatformStore((s) => s.users);
  const sellerPublishProduct = usePlatformStore((s) => s.sellerPublishProduct);
  const adminDeleteProduct = usePlatformStore((s) => s.adminDeleteProduct);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);

  const [cardSizes, setCardSizes] = useState<Record<string, StandardSize>>({});
  const [bottomCartExpanded, setBottomCartExpanded] = useState(false);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.priceKzt * item.quantity, 0);

  const currentRole = getEffectiveUserRole(registeredUser, users);
  const canPublish = canPublishToBuy(currentRole);

  const selectedCategory = (params.get('category') as BuyCategorySlug | null) ?? null;
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [selectedSize, setSelectedSize] = useState<StandardSize | ''>('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [showPublishForm, setShowPublishForm] = useState(false);

  // Inline partner login box for shop owners / ateliers opening /buy on a new phone
  const [showPartnerLogin, setShowPartnerLogin] = useState(false);
  const [loginContact, setLoginContact] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Seller self-publish form state (real products only, multi-photo Vercel Blob CDN!)
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BuyCategorySlug>('hoodies');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [composition, setComposition] = useState('');
  const [sellerName, setSellerName] = useState(registeredUser?.nickname ?? '');
  const [sellerCity, setSellerCity] = useState('Алматы');
  const [kaspiPhone, setKaspiPhone] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [sizes, setSizes] = useState<StandardSize[]>(['S', 'M', 'L']);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [kaspiQrDataUrl, setKaspiQrDataUrl] = useState<string>('');
  const [uploadBusy, setUploadBusy] = useState(false);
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

  async function handlePartnerLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    if (!loginContact.trim() || loginPassword.trim().length < 6) {
      setLoginError('Введите email/телефон и пароль (от 6 символов).');
      return;
    }
    setLoginBusy(true);
    try {
      await authLoginRemote({ contact: loginContact.trim(), password: loginPassword });
      setLoginPassword('');
      setShowPartnerLogin(false);
      const nextState = usePlatformStore.getState();
      const nextRole = getEffectiveUserRole(nextState.registeredUser, nextState.users);
      const nick = nextState.registeredUser?.nickname ?? loginContact.trim();
      setSellerName((prev) => prev || nick);
      if (canPublishToBuy(nextRole)) {
        setShowPublishForm(true);
        setPublishNotice(`Добро пожаловать, ${nick}! Теперь вы можете размещать реальные товары в BUY.`);
      } else {
        setPublishNotice(`Вы вошли как покупатель. Для публикации товаров запросите права партнёра у ${SAMMI_OWNER_EMAIL}.`);
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Не удалось войти. Проверьте контакт и пароль.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleAddProductPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const slots = Math.max(0, 4 - photoUrls.length);
    const batch = files.slice(0, slots);
    if (batch.length === 0) return;
    setUploadBusy(true);
    try {
      const uploaded: string[] = [];
      for (const file of batch) {
        uploaded.push(await uploadSammiImage(file, 'products'));
      }
      setPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 4));
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  }

  async function handleUploadKaspiQr(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setUploadBusy(true);
    try {
      const url = await uploadSammiImage(file, 'kaspi-qr');
      setKaspiQrDataUrl(url);
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  }

  function toggleSizeOption(sz: StandardSize) {
    setSizes((prev) => (prev.includes(sz) ? prev.filter((x) => x !== sz) : [...prev, sz]));
  }

  function handlePublish(e: FormEvent) {
    e.preventDefault();
    const priceKzt = Number(price);
    if (!title.trim() || !sellerName.trim() || !Number.isFinite(priceKzt) || priceKzt <= 0) return;
    const fallbackUrl = categories.find((c) => c.slug === category)?.image || '/images/garment-coat.jpg';
    const photos =
      photoUrls.length > 0
        ? photoUrls.map((url, idx) => ({ url, label: idx === 0 ? 'Основное фото' : `Фото ${idx + 1}` }))
        : [{ url: fallbackUrl, label: 'Основное фото' }];

    sellerPublishProduct({
      title: title.trim(),
      category,
      priceKzt,
      description: description.trim() || 'Реальное изделие от партнёра SAMMI.',
      fabricComposition: composition.trim() || 'Уточняйте у продавца',
      fabricCare: 'По рекомендациям на ярлыке.',
      manufacturerId: registeredUser?.contact || `seller-${Date.now().toString(36)}`,
      manufacturerName: sellerName.trim(),
      manufacturerCity: sellerCity.trim() || 'Алматы',
      kaspiPhone: kaspiPhone.trim() || undefined,
      kaspiQrDataUrl: kaspiQrDataUrl || undefined,
      instagramUrl: instagramUrl.trim() || undefined,
      tiktokUrl: tiktokUrl.trim() || undefined,
      sizes: sizes.length > 0 ? sizes : ['M'],
      colors: [{ name: 'Как на фото', hex: '#18181B' }],
      photos,
      popular: false,
      inStock: true,
      stockCount: 10,
    });
    setPublishNotice(`Товар «${title.trim()}» опубликован в облачном каталоге BUY и сразу виден всем покупателям!`);
    setTitle('');
    setPrice('');
    setDescription('');
    setComposition('');
    setPhotoUrls([]);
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
            Только реальные товары от подключённых магазинов и ателье. Быстрый выбор стандартного размера (XS–XXL) и оплата через Kaspi без обязательной регистрации.
          </p>
        </div>
        {canPublish ? (
          <button
            type="button"
            onClick={() => {
              if (!sellerName && registeredUser?.nickname) setSellerName(registeredUser.nickname);
              setShowPublishForm((v) => !v);
            }}
            className="bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-brand-500"
          >
            {showPublishForm ? 'Скрыть форму публикации' : '+ Разместить товар в BUY'}
          </button>
        ) : (
          <div className="flex max-w-md flex-col gap-2 border border-gray-200 bg-paper px-4 py-3 text-xs text-gray-600">
            <div>
              Размещать товары могут партнёры SAMMI (магазины и ателье). Для подключения напишите на{' '}
              <a href={`mailto:${SAMMI_OWNER_EMAIL}`} className="font-semibold text-brand-600 underline">
                {SAMMI_OWNER_EMAIL}
              </a>
              .
            </div>
            {!registeredUser ? (
              <button
                type="button"
                onClick={() => setShowPartnerLogin((v) => !v)}
                className="w-fit bg-ink px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-paper hover:bg-brand-500"
              >
                {showPartnerLogin ? 'Скрыть вход' : 'Вход для партнёров / продавцов'}
              </button>
            ) : null}
          </div>
        )}
      </div>

      {/* Inline Partner Login for shop owners */}
      {!registeredUser && showPartnerLogin ? (
        <form onSubmit={handlePartnerLogin} className="mt-5 space-y-3 border border-brand-500/40 bg-paper p-5 text-xs">
          <p className="font-semibold text-ink">
            Вход для партнёров SAMMI BUY (при первом входе введите желаемый пароль от 6 символов)
          </p>
          {loginError ? <Notice kind="error">{loginError}</Notice> : null}
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] flex-1">
              <label htmlFor="buy-login-contact" className="block font-semibold text-gray-700">Email или телефон</label>
              <input
                id="buy-login-contact"
                required
                value={loginContact}
                onChange={(e) => setLoginContact(e.target.value)}
                placeholder="shop@mail.ru или +7701..."
                className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-[180px] flex-1">
              <label htmlFor="buy-login-pass" className="block font-semibold text-gray-700">Пароль</label>
              <input
                id="buy-login-pass"
                type="password"
                required
                minLength={6}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loginBusy}
              className="bg-brand-500 px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
            >
              {loginBusy ? 'Вход…' : 'Войти'}
            </button>
          </div>
        </form>
      ) : null}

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
                <p className="font-medium">Доступные размеры (XS–XXL)</p>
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
              <label htmlFor="sp-seller" className="block font-medium">Название магазина / ателье *</label>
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
              <label htmlFor="sp-photo" className="block font-medium">
                Фотографии товара (до 4 фото · {photoUrls.length}/4)
              </label>
              <input
                id="sp-photo"
                type="file"
                accept="image/*"
                multiple
                disabled={uploadBusy || photoUrls.length >= 4}
                onChange={(e) => void handleAddProductPhotos(e)}
                className="mt-1 w-full text-xs"
              />
              {photoUrls.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {photoUrls.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="relative h-14 w-14 border border-gray-200">
                      <img src={url} alt={`Фото ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-white"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <div>
              <label htmlFor="sp-qr" className="block font-medium">Изображение Kaspi QR (опционально)</label>
              <input
                id="sp-qr"
                type="file"
                accept="image/*"
                disabled={uploadBusy}
                onChange={(e) => void handleUploadKaspiQr(e)}
                className="mt-1 w-full text-xs"
              />
              {kaspiQrDataUrl ? (
                <img src={kaspiQrDataUrl} alt="Kaspi QR" className="mt-2 h-16 w-16 border object-contain bg-white" />
              ) : null}
            </div>
          </div>

          <button
            type="submit"
            disabled={uploadBusy}
            className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600 disabled:opacity-50"
          >
            {uploadBusy ? 'Загрузка фотографий в облако…' : 'Опубликовать товар в BUY'}
          </button>
        </form>
      ) : null}

      {/* Partner Stores & Brands Showcase (only active real partner brands!) */}
      {brands.filter((b) => b.status === 'active').length > 0 ? (
        <section className="mt-6 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-600">
            Магазины и бренды SAMMI
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {brands
              .filter((b) => b.status === 'active')
              .map((b) => (
                <article key={b.id} className="flex flex-col justify-between border border-gray-200 bg-paper p-4">
                  <div className="flex items-center gap-3">
                    {b.logoUrl ? (
                      <img src={b.logoUrl} alt={b.name} className="h-12 w-12 rounded-full border object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ink font-display text-lg font-bold text-paper">
                        {b.name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-ink">{b.name}</h3>
                      <p className="text-xs text-gray-600">{b.city}</p>
                    </div>
                  </div>
                  {b.coverUrl ? (
                    <img src={b.coverUrl} alt={b.name} className="mt-3 aspect-[16/9] w-full border border-gray-100 object-cover" />
                  ) : null}
                  <Link
                    to={`/buy/brand/${b.id}`}
                    className="mt-3 block w-full border border-ink py-2 text-center text-xs font-semibold uppercase tracking-wider text-ink transition-colors hover:bg-ink hover:text-paper"
                  >
                    Посмотреть каталог
                  </Link>
                </article>
              ))}
          </div>
        </section>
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
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600">Размер (XS–XXL)</h2>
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
                Мы не добавляем фальшивые товары и выдуманных продавцов. Подключённые бренды и ателье публикуют свои реальные изделия с фото, размерами XS–XXL и реквизитами Kaspi.
              </p>
              {canPublish ? (
                <button
                  type="button"
                  onClick={() => setShowPublishForm(true)}
                  className="mt-6 bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600"
                >
                  + Разместить первый реальный товар
                </button>
              ) : (
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {!registeredUser ? (
                    <button
                      type="button"
                      onClick={() => setShowPartnerLogin(true)}
                      className="bg-ink px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-500"
                    >
                      Вход для партнёров (разместить товары)
                    </button>
                  ) : null}
                  <Link
                    to="/create"
                    className="border border-brand-500 bg-brand-50 px-6 py-3 text-sm font-semibold text-brand-700"
                  >
                    Создать одежду в CREATE →
                  </Link>
                </div>
              )}
            </div>
          ) : filtered.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              По выбранным фильтрам товаров нет.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((p) => {
                const chosenSize = cardSizes[p.id] ?? p.sizes[0] ?? 'M';
                const cartKey = `${p.id}::${chosenSize}::${p.colors[0]?.name ?? 'Как на фото'}`;
                const inCartItem = cart.find((c) => c.productId === p.id);
                const rating = averageRating(p.reviews);
                const canDeleteThis =
                  currentRole === 'admin' ||
                  (canPublish && registeredUser && p.manufacturerId === registeredUser.contact);

                function handleToggleHeartCart() {
                  if (inCartItem) {
                    removeFromCart(inCartItem.key);
                  } else {
                    addToCart({
                      productId: p.id,
                      title: p.title,
                      size: chosenSize,
                      color: p.colors[0]?.name ?? 'Как на фото',
                      priceKzt: p.priceKzt,
                      quantity: 1,
                      photo: p.photos[0]?.url ?? '/images/garment-hoodie.jpg',
                      manufacturerName: p.manufacturerName,
                      manufacturerId: p.manufacturerId,
                      kaspiPhone: p.kaspiPhone,
                      kaspiQrDataUrl: p.kaspiQrDataUrl,
                    });
                  }
                }

                return (
                  <article key={p.id} className="group flex flex-col border border-gray-200 bg-paper transition-shadow hover:shadow-md">
                    <div className="relative aspect-[3/4] overflow-hidden bg-gray-50">
                      <Link to={`/buy/product/${p.id}`} className="block h-full w-full">
                        <img src={p.photos[0]?.url} alt={p.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      </Link>
                      <button
                        type="button"
                        onClick={handleToggleHeartCart}
                        aria-label={inCartItem ? 'Убрать из корзины' : 'Добавить в корзину'}
                        title={inCartItem ? 'В корзине — нажмите чтобы убрать' : 'Добавить в корзину'}
                        className={`absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border bg-paper/95 text-lg shadow-sm transition-transform hover:scale-105 ${
                          inCartItem ? 'border-brand-500' : 'border-gray-200'
                        }`}
                      >
                        {inCartItem ? '❤️' : '🤍'}
                      </button>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-gray-600">
                          <span>{p.manufacturerName}</span>
                          <span>{rating ? `★ ${rating} (${p.reviews.length})` : 'Нет отзывов'}</span>
                        </div>
                        <h3 className="font-semibold text-ink">
                          <Link to={`/buy/product/${p.id}`} className="hover:text-brand-500">{p.title}</Link>
                        </h3>
                        <p className="text-xs text-gray-600">{p.fabricComposition}</p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {p.sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setCardSizes((prev) => ({ ...prev, [p.id]: sz }))}
                              className={`border px-2 py-0.5 text-[11px] font-medium ${
                                chosenSize === sz
                                  ? 'border-ink bg-ink text-paper'
                                  : 'border-gray-200 bg-milk text-ink hover:border-ink'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="mt-4 space-y-2.5 border-t border-gray-100 pt-3">
                        <div className="flex items-center justify-between">
                          <p className="text-lg font-bold text-ink">{formatKzt(p.priceKzt)}</p>
                          {canDeleteThis ? (
                            <button
                              type="button"
                              onClick={() => adminDeleteProduct(p.id)}
                              className="text-[11px] text-danger underline"
                            >
                              Удалить
                            </button>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={handleToggleHeartCart}
                          data-cart-key={cartKey}
                          className={`block w-full py-2.5 text-center text-xs font-semibold uppercase tracking-wider transition-colors ${
                            inCartItem
                              ? 'border border-brand-500 bg-brand-50 text-brand-600 hover:bg-brand-100'
                              : 'bg-brand-500 text-paper hover:bg-brand-600'
                          }`}
                        >
                          {inCartItem ? '❤️ В корзине' : '🤍 В корзину'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Floating Bottom Cart Bar (restaurant / online-order style) */}
      {cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-50 border-t border-gray-200 bg-paper/98 shadow-2xl backdrop-blur-md">
          <div className="mx-auto max-w-4xl px-4 py-3 sm:px-6">
            {bottomCartExpanded ? (
              <div className="mb-3 max-h-60 space-y-2 overflow-y-auto border-b border-gray-200 pb-3">
                {cart.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img src={item.photo} alt={item.title} className="h-10 w-10 shrink-0 object-cover border border-gray-200" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{item.title}</p>
                        <p className="text-gray-600">Размер {item.size} · {formatKzt(item.priceKzt)}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.key, item.quantity - 1)}
                        className="flex h-7 w-7 items-center justify-center border border-gray-300 bg-milk font-bold"
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.key, item.quantity + 1)}
                        className="flex h-7 w-7 items-center justify-center border border-gray-300 bg-milk font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setBottomCartExpanded((v) => !v)}
                className="flex items-center gap-3 text-left"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-paper">
                  {cartCount}
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink">
                    Корзина {bottomCartExpanded ? '▾' : '▴'}
                  </p>
                  <p className="text-sm font-bold text-brand-600">{formatKzt(cartTotal)}</p>
                </div>
              </button>

              <Link
                to="/cart"
                className="bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper transition-colors hover:bg-brand-500"
              >
                Оформить заказ →
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
