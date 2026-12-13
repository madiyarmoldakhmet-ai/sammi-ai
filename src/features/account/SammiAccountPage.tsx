import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { OrderTimeline, orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { usePlatformStore } from '@/features/platform/platformStore';
import { STANDARD_SIZES, formatKzt, type CustomMeasurements, type StandardSize } from '@/features/platform/types';
import { isSupabaseConfigured } from '@/shared/lib/supabase';
import { Notice } from '@/shared/ui/ui';

type AccountTab = 'profile' | 'sizes' | 'favorites' | 'designs' | 'orders' | 'addresses';

export function SammiAccountPage() {
  const [params, setParams] = useSearchParams();
  const activeTab = (params.get('tab') as AccountTab | null) ?? 'orders';
  const { user, signOut } = useAuth();

  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const updateBuyerProfile = usePlatformStore((s) => s.updateBuyerProfile);
  const saveMeasurements = usePlatformStore((s) => s.saveMeasurements);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const savedDesigns = usePlatformStore((s) => s.savedDesigns);
  const deleteDesignProject = usePlatformStore((s) => s.deleteDesignProject);
  const fabrics = usePlatformStore((s) => s.fabrics);
  const orders = usePlatformStore((s) => s.orders);
  const confirmDemoPayment = usePlatformStore((s) => s.confirmDemoPayment);
  const addresses = usePlatformStore((s) => s.addresses);
  const addAddress = usePlatformStore((s) => s.addAddress);
  const removeAddress = usePlatformStore((s) => s.removeAddress);

  // Profile form state
  const [name, setName] = useState(buyerProfile.name);
  const [email, setEmail] = useState(user?.email ?? buyerProfile.email);
  const [phone, setPhone] = useState(buyerProfile.phone);
  const [city, setCity] = useState(buyerProfile.city);
  const [notice, setNotice] = useState<string | null>(null);

  // Measurements form state
  const [stdSize, setStdSize] = useState<StandardSize>(buyerProfile.savedStandardSize);
  const [measures, setMeasures] = useState<CustomMeasurements>(buyerProfile.savedMeasurements);

  // New address form
  const [addrLabel, setAddrLabel] = useState('Офис');
  const [addrCity, setAddrCity] = useState(buyerProfile.city);
  const [addrStreet, setAddrStreet] = useState('');
  const [addrPhone, setAddrPhone] = useState(buyerProfile.phone);

  const favoriteProducts = products.filter((p) => favorites.includes(p.id));

  function setTab(t: AccountTab) {
    setNotice(null);
    setParams({ tab: t });
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    updateBuyerProfile({ name, email, phone, city });
    setNotice('Личные данные сохранены.');
  }

  function handleSaveMeasures(e: FormEvent) {
    e.preventDefault();
    saveMeasurements(stdSize, measures);
    setNotice('Размеры и индивидуальные мерки сохранены.');
  }

  function handleAddAddress(e: FormEvent) {
    e.preventDefault();
    if (!addrStreet.trim()) return;
    addAddress({
      label: addrLabel.trim() || 'Адрес',
      recipientName: buyerProfile.name,
      phone: addrPhone.trim() || buyerProfile.phone,
      city: addrCity.trim() || 'Алматы',
      streetAddress: addrStreet.trim(),
    });
    setAddrStreet('');
    setNotice('Новый адрес доставки добавлен.');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">Личный кабинет покупателя</p>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">{buyerProfile.name}</h1>
          <p className="mt-1 text-sm text-gray-600">{user?.email ?? buyerProfile.email} · {buyerProfile.city}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/create" className="bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper hover:bg-brand-600">
            Новый дизайн (CREATE)
          </Link>
          {isSupabaseConfigured && user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="border border-gray-300 px-4 py-2.5 text-sm hover:border-ink"
            >
              Выйти
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <nav aria-label="Разделы личного кабинета" className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'orders', label: `Заказы (${orders.length})` },
          { id: 'designs', label: `Сохранённые дизайны (${savedDesigns.length})` },
          { id: 'favorites', label: `Избранное (${favoriteProducts.length})` },
          { id: 'sizes', label: 'Мои размеры и мерки' },
          { id: 'addresses', label: `Адреса (${addresses.length})` },
          { id: 'profile', label: 'Личные данные' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as AccountTab)}
            className={`border px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === t.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper hover:border-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {notice ? <div className="mt-5"><Notice kind="success">{notice}</Notice></div> : null}

      {/* ORDERS */}
      {activeTab === 'orders' ? (
        <section className="mt-6 space-y-5">
          {orders.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Заказов пока нет. Оформите готовое изделие в BUY или создайте свой дизайн в CREATE.
            </div>
          ) : (
            orders.map((order) => (
              <article key={order.id} className="space-y-4 border border-gray-200 bg-paper p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold">{order.orderNumber}</h2>
                      <span className="bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
                        {order.orderType === 'custom_design' ? 'CREATE · Пошив' : 'BUY · Готовое'}
                      </span>
                      <span className="border border-gray-200 px-2.5 py-0.5 text-xs">
                        {paymentMethodLabel(order.paymentMethod)} · {paymentStatusLabel(order.paymentStatus)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      Ателье / продавец: <strong>{order.atelierName}</strong> · Доставка: {order.deliveryCity}, {order.deliveryAddress}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold">{formatKzt(order.totalKzt)}</p>
                    <p className="text-xs font-medium text-brand-600">{orderStatusLabel(order.fulfillmentStatus)}</p>
                  </div>
                </div>

                {order.customDesign ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-milk p-3.5 text-xs">
                    <div>
                      <p className="font-semibold text-ink">{order.customDesign.title}</p>
                      <p className="text-gray-600">
                        Ткань: {order.customDesign.fabricName} ({order.customDesign.fabricShade}) · {order.customDesign.fabricComposition}
                      </p>
                    </div>
                    <span className="h-6 w-6 rounded-full border border-gray-300" style={{ backgroundColor: order.customDesign.fabricHex }} />
                  </div>
                ) : null}

                <OrderTimeline status={order.fulfillmentStatus} />

                {order.paymentStatus !== 'paid' ? (
                  <button
                    type="button"
                    onClick={() => confirmDemoPayment(order.id)}
                    className="bg-brand-500 px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-600"
                  >
                    Оплатить через Kaspi ({formatKzt(order.totalKzt)})
                  </button>
                ) : null}
              </article>
            ))
          )}
        </section>
      ) : null}

      {/* SAVED DESIGNS */}
      {activeTab === 'designs' ? (
        <section className="mt-6">
          {savedDesigns.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              <p>У вас пока нет сохранённых дизайнов.</p>
              <Link to="/create" className="mt-4 inline-block bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper">
                Создать первый дизайн →
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {savedDesigns.map((d) => {
                const fab = fabrics.find((f) => f.id === d.fabricId);
                const gLabel = CREATE_GARMENT_OPTIONS.find((g) => g.id === d.garmentType)?.label ?? d.garmentType;
                return (
                  <article key={d.id} className="flex flex-col justify-between border border-gray-200 bg-paper p-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-brand-600">{gLabel}</span>
                        {fab ? <span className="h-4 w-4 rounded-full border border-gray-300" style={{ backgroundColor: fab.hex }} /> : null}
                      </div>
                      <h2 className="font-semibold text-ink">{d.title}</h2>
                      <p className="text-xs text-gray-600">{fab ? `${fab.name} · ${fab.composition}` : 'Ткань выбрана'}</p>
                      <p className="text-xs text-gray-600">
                        Размер: {d.sizing.mode === 'standard' ? d.sizing.standardSize : d.sizing.mode === 'custom' ? 'Индивидуальные мерки' : 'Не указан'}
                      </p>
                      <p className="pt-1 text-sm font-semibold">{formatKzt(d.estimatedPriceKzt)}</p>
                    </div>
                    <div className="mt-4 flex gap-2 border-t border-gray-100 pt-3">
                      <Link to="/create" className="flex-1 bg-ink py-2 text-center text-xs font-medium text-paper hover:bg-brand-500">
                        Доработать
                      </Link>
                      <button
                        type="button"
                        onClick={() => deleteDesignProject(d.id)}
                        className="border border-gray-200 px-3 py-2 text-xs text-gray-600 hover:border-danger hover:text-danger"
                      >
                        Удалить
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* FAVORITES */}
      {activeTab === 'favorites' ? (
        <section className="mt-6">
          {favoriteProducts.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              В избранном пока пусто. <Link to="/buy" className="text-brand-600 underline">Перейти в каталог BUY</Link>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {favoriteProducts.map((p) => (
                <article key={p.id} className="border border-gray-200 bg-paper">
                  <Link to={`/buy/product/${p.id}`} className="block aspect-[3/4] overflow-hidden bg-gray-50">
                    <img src={p.photos[0]?.url} alt={p.title} className="h-full w-full object-cover" />
                  </Link>
                  <div className="space-y-2 p-4">
                    <h2 className="text-sm font-medium">{p.title}</h2>
                    <p className="text-sm font-semibold">{formatKzt(p.priceKzt)}</p>
                    <div className="flex gap-2 pt-1">
                      <Link to={`/buy/product/${p.id}`} className="flex-1 bg-ink py-2 text-center text-xs text-paper">Купить</Link>
                      <button type="button" onClick={() => toggleFavorite(p.id)} className="border border-gray-200 px-3 py-2 text-xs text-gray-600">
                        Убрать
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* SIZES & MEASUREMENTS */}
      {activeTab === 'sizes' ? (
        <form onSubmit={handleSaveMeasures} className="mt-6 max-w-2xl space-y-6 border border-gray-200 bg-paper p-6">
          <div>
            <h2 className="font-display text-2xl font-bold">Сохранённые размеры и мерки</h2>
            <p className="mt-1 text-sm text-gray-600">Эти параметры автоматически подставляются в AI-конструкторе CREATE.</p>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Стандартный размер</p>
            <div className="grid grid-cols-6 gap-2">
              {STANDARD_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setStdSize(sz)}
                  className={`border py-2.5 text-sm font-semibold ${stdSize === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { key: 'heightCm', label: 'Рост (см)' },
              { key: 'chestCm', label: 'Обхват груди (см)' },
              { key: 'waistCm', label: 'Обхват талии (см)' },
              { key: 'hipsCm', label: 'Обхват бёдер (см)' },
              { key: 'shoulderWidthCm', label: 'Ширина плеч (см)' },
              { key: 'sleeveLengthCm', label: 'Длина рукава (см)' },
              { key: 'garmentLengthCm', label: 'Длина изделия (см)' },
              { key: 'inseamCm', label: 'Длина ноги / шов (см)' },
            ].map((f) => (
              <label key={f.key} className="space-y-1 text-sm">
                <span className="font-medium">{f.label}</span>
                <input
                  type="number"
                  value={measures[f.key as keyof CustomMeasurements] ?? ''}
                  onChange={(e) => {
                    const v = e.target.value.trim() === '' ? undefined : Number(e.target.value);
                    setMeasures((prev) => ({ ...prev, [f.key]: v }));
                  }}
                  className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm"
                />
              </label>
            ))}
          </div>
          <button type="submit" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
            Сохранить размеры
          </button>
        </form>
      ) : null}

      {/* ADDRESSES */}
      {activeTab === 'addresses' ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-4 border border-gray-200 bg-paper p-5 text-sm">
                <div>
                  <p className="font-semibold">{a.label}</p>
                  <p className="mt-1 text-gray-800">{a.city}, {a.streetAddress}</p>
                  <p className="text-xs text-gray-600">{a.recipientName} · {a.phone}</p>
                </div>
                <button type="button" onClick={() => removeAddress(a.id)} className="text-xs text-gray-600 underline hover:text-danger">
                  Удалить
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAddress} className="space-y-4 border border-gray-200 bg-paper p-6 text-sm">
            <h2 className="font-display text-2xl font-bold">Добавить адрес доставки</h2>
            <div>
              <label htmlFor="ad-lbl" className="block font-medium">Название (Дом / Офис)</label>
              <input id="ad-lbl" value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="ad-city" className="block font-medium">Город</label>
              <input id="ad-city" autoComplete="address-level2" value={addrCity} onChange={(e) => setAddrCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="ad-str" className="block font-medium">Улица, дом, квартира</label>
              <textarea id="ad-str" rows={2} autoComplete="street-address" required value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="ad-tel" className="block font-medium">Телефон получателя</label>
              <input id="ad-tel" type="tel" autoComplete="tel" value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <button type="submit" className="bg-ink px-6 py-3 text-sm font-medium text-paper hover:bg-brand-500">
              Сохранить адрес
            </button>
          </form>
        </div>
      ) : null}

      {/* PROFILE */}
      {activeTab === 'profile' ? (
        <form onSubmit={handleSaveProfile} className="mt-6 max-w-xl space-y-4 border border-gray-200 bg-paper p-6 text-sm">
          <h2 className="font-display text-2xl font-bold">Личные данные</h2>
          <div>
            <label htmlFor="pr-name" className="block font-medium">Имя и фамилия</label>
            <input id="pr-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
          </div>
          <div>
            <label htmlFor="pr-email" className="block font-medium">Email</label>
            <input id="pr-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
          </div>
          <div>
            <label htmlFor="pr-phone" className="block font-medium">Телефон</label>
            <input id="pr-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
          </div>
          <div>
            <label htmlFor="pr-city" className="block font-medium">Город</label>
            <input id="pr-city" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
          </div>
          <button type="submit" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
            Сохранить изменения
          </button>
        </form>
      ) : null}
    </main>
  );
}
