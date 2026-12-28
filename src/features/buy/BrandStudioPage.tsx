import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  canPublishToBuy,
  getEffectiveUserRole,
  usePlatformStore,
} from '@/features/platform/platformStore';
import { SAMMI_OWNER_EMAIL, formatKzt } from '@/features/platform/types';
import { uploadSammiImage } from '@/shared/lib/imageUpload';
import { Notice } from '@/shared/ui/ui';

function norm(s: string) {
  return s.trim().toLowerCase();
}

export function BrandStudioPage() {
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const users = usePlatformStore((s) => s.users);
  const brands = usePlatformStore((s) => s.brands);
  const orders = usePlatformStore((s) => s.orders);
  const commissions = usePlatformStore((s) => s.commissions);
  const upsertBrandRemote = usePlatformStore((s) => s.upsertBrandRemote);

  const role = getEffectiveUserRole(registeredUser, users);
  const allowed = canPublishToBuy(role);

  const myBrand = useMemo(() => {
    if (!registeredUser) return null;
    const me = norm(registeredUser.contact);
    return brands.find((b) => norm(b.ownerContact) === me) ?? (role === 'admin' ? brands[0] ?? null : null);
  }, [brands, registeredUser, role]);

  const [name, setName] = useState(myBrand?.name ?? registeredUser?.nickname ?? '');
  const [city, setCity] = useState(myBrand?.city ?? 'Алматы');
  const [address, setAddress] = useState(myBrand?.address ?? '');
  const [description, setDescription] = useState(myBrand?.description ?? '');
  const [contactPhone, setContactPhone] = useState(myBrand?.contactPhone ?? '');
  const [contactEmail, setContactEmail] = useState(myBrand?.contactEmail ?? registeredUser?.contact ?? '');
  const [kaspiPhone, setKaspiPhone] = useState(myBrand?.kaspiPhone ?? '');
  const [kaspiQrDataUrl, setKaspiQrDataUrl] = useState(myBrand?.kaspiQrDataUrl ?? '');
  const [logoUrl, setLogoUrl] = useState(myBrand?.logoUrl ?? '');
  const [coverUrl, setCoverUrl] = useState(myBrand?.coverUrl ?? '');
  const [instagramUrl, setInstagramUrl] = useState(myBrand?.instagramUrl ?? '');
  const [tiktokUrl, setTiktokUrl] = useState(myBrand?.tiktokUrl ?? '');
  const [twoGisUrl, setTwoGisUrl] = useState(myBrand?.twoGisUrl ?? '');
  const [videoUrl, setVideoUrl] = useState(myBrand?.videoUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!myBrand) return;
    setName(myBrand.name);
    setCity(myBrand.city);
    setAddress(myBrand.address ?? '');
    setDescription(myBrand.description);
    setContactPhone(myBrand.contactPhone);
    setContactEmail(myBrand.contactEmail);
    setKaspiPhone(myBrand.kaspiPhone ?? '');
    setKaspiQrDataUrl(myBrand.kaspiQrDataUrl ?? '');
    setLogoUrl(myBrand.logoUrl ?? '');
    setCoverUrl(myBrand.coverUrl ?? '');
    setInstagramUrl(myBrand.instagramUrl ?? '');
    setTiktokUrl(myBrand.tiktokUrl ?? '');
    setTwoGisUrl(myBrand.twoGisUrl ?? '');
    setVideoUrl(myBrand.videoUrl ?? '');
  }, [myBrand?.id]);

  // Own brand orders & 10% commission stats ONLY (zero access to other brands!)
  const myOrders = useMemo(() => {
    if (!myBrand && !registeredUser) return [];
    return orders.filter(
      (o) =>
        (myBrand && (o.atelierId === myBrand.id || o.atelierName === myBrand.name)) ||
        (registeredUser && o.atelierId === registeredUser.contact),
    );
  }, [orders, myBrand, registeredUser]);

  const paidOrders = myOrders.filter((o) => o.paymentStatus === 'paid');
  const completedOrders = myOrders.filter((o) => o.fulfillmentStatus === 'delivered');
  const refundedOrders = myOrders.filter((o) => o.paymentStatus === 'refunded');
  const totalTurnover = paidOrders.reduce((s, o) => s + o.totalKzt, 0);
  const myCommissions = commissions.filter(
    (c) =>
      c.status !== 'reversed' &&
      ((myBrand && (c.partnerId === myBrand.id || c.partnerName === myBrand.name)) ||
        (registeredUser && c.partnerId === registeredUser.contact)),
  );
  const totalCommissionKzt = myCommissions.reduce((s, c) => s + c.commissionKzt, 0);

  if (!allowed) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold">Кабинет магазина и бренда</h1>
        <p className="mt-3 text-sm text-gray-600">
          Доступ к кабинету магазина предоставляется после активации партнёра владельцем SAMMI. Для подключения напишите на{' '}
          <a href={`mailto:${SAMMI_OWNER_EMAIL}`} className="font-semibold text-brand-500 underline">
            {SAMMI_OWNER_EMAIL}
          </a>
          .
        </p>
        <Link to="/buy" className="mt-6 inline-block bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper">
          Перейти в BUY
        </Link>
      </main>
    );
  }

  async function handleFile(
    e: ChangeEvent<HTMLInputElement>,
    folder: 'logos' | 'products' | 'kaspi-qr',
    setter: (v: string) => void,
  ) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setBusy(true);
    try {
      setter(await uploadSammiImage(file, folder));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const saved = await upsertBrandRemote({
        ...(myBrand ? { id: myBrand.id } : {}),
        name: name.trim(),
        city: city.trim() || 'Алматы',
        address: address.trim() || undefined,
        description: description.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        kaspiPhone: kaspiPhone.trim() || undefined,
        kaspiQrDataUrl: kaspiQrDataUrl || undefined,
        logoUrl: logoUrl || undefined,
        coverUrl: coverUrl || undefined,
        instagramUrl: instagramUrl.trim() || undefined,
        tiktokUrl: tiktokUrl.trim() || undefined,
        twoGisUrl: twoGisUrl.trim() || undefined,
        videoUrl: videoUrl.trim() || undefined,
      });
      setNotice(`Страница бренда «${saved.name}» (код ${saved.partnerCode}) сохранена и опубликована в BUY!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения профиля магазина.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            Кабинет магазина и бренда {myBrand ? `· Код ${myBrand.partnerCode}` : ''}
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold">{myBrand?.name || 'Настройка страницы бренда'}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {myBrand ? (
            <Link to={`/buy/brand/${myBrand.id}`} className="border border-ink px-4 py-2 text-xs font-semibold hover:bg-ink hover:text-paper">
              Открыть публичную страницу →
            </Link>
          ) : null}
          <Link to="/buy" className="bg-brand-500 px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-600">
            + Управление товарами в BUY
          </Link>
        </div>
      </div>

      {/* Partner's OWN analytics & 10% SAMMI commission (strictly isolated) */}
      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs uppercase tracking-wider text-gray-600">Ваши заказы / Продажи</p>
          <p className="mt-2 font-display text-3xl font-bold">{myOrders.length} / {paidOrders.length}</p>
          <p className="mt-1 text-xs text-gray-500">Завершено: {completedOrders.length} · Возвраты: {refundedOrders.length}</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs uppercase tracking-wider text-gray-600">Ваш оборот (оплачено)</p>
          <p className="mt-2 font-display text-3xl font-bold">{formatKzt(totalTurnover)}</p>
          <p className="mt-1 text-xs text-gray-500">Только ваши подтверждённые продажи</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs uppercase tracking-wider text-gray-600">Комиссия SAMMI (10%)</p>
          <p className="mt-2 font-display text-3xl font-bold text-brand-500">{formatKzt(totalCommissionKzt)}</p>
          <p className="mt-1 text-xs text-gray-500">Начисляется только по оплаченным заказам</p>
        </div>
        <div className="border border-gray-200 bg-paper p-5">
          <p className="text-xs uppercase tracking-wider text-gray-600">Остаток партнёра (90%)</p>
          <p className="mt-2 font-display text-3xl font-bold">{formatKzt(Math.max(0, totalTurnover - totalCommissionKzt))}</p>
          <p className="mt-1 text-xs text-gray-500">До учёта собственных расходов</p>
        </div>
      </section>

      {notice ? <div className="mt-5"><Notice kind="success">{notice}</Notice></div> : null}
      {error ? <div className="mt-5"><Notice kind="error">{error}</Notice></div> : null}

      <form onSubmit={(e) => void handleSave(e)} className="mt-6 space-y-4 border border-gray-200 bg-paper p-6 text-sm">
        <h2 className="font-display text-2xl font-bold">Профиль магазина / бренда</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="br-name" className="block text-xs font-semibold">Название бренда *</label>
            <input id="br-name" required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
          <div>
            <label htmlFor="br-city" className="block text-xs font-semibold">Город *</label>
            <input id="br-city" required value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
          <div>
            <label htmlFor="br-addr" className="block text-xs font-semibold">Адрес</label>
            <input id="br-addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Улица, ТРЦ, бутик" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
        </div>
        <div>
          <label htmlFor="br-desc" className="block text-xs font-semibold">Описание бренда</label>
          <textarea id="br-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="br-phone" className="block text-xs font-semibold">Контактный телефон</label>
            <input id="br-phone" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
          <div>
            <label htmlFor="br-email" className="block text-xs font-semibold">Email</label>
            <input id="br-email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
          <div>
            <label htmlFor="br-kaspi" className="block text-xs font-semibold">Номер Kaspi</label>
            <input id="br-kaspi" type="tel" value={kaspiPhone} onChange={(e) => setKaspiPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="br-ig" className="block text-xs font-semibold">Instagram</label>
            <input id="br-ig" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
          </div>
          <div>
            <label htmlFor="br-tt" className="block text-xs font-semibold">TikTok</label>
            <input id="br-tt" type="url" value={tiktokUrl} onChange={(e) => setTiktokUrl(e.target.value)} placeholder="https://tiktok.com/@..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
          </div>
          <div>
            <label htmlFor="br-2gis" className="block text-xs font-semibold">Ссылка на 2GIS</label>
            <input id="br-2gis" type="url" value={twoGisUrl} onChange={(e) => setTwoGisUrl(e.target.value)} placeholder="https://2gis.kz/..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
          </div>
          <div>
            <label htmlFor="br-vid" className="block text-xs font-semibold">Видео бренда (ссылка)</label>
            <input id="br-vid" type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs" />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="br-logo" className="block text-xs font-semibold">Логотип бренда</label>
            <input id="br-logo" type="file" accept="image/*" disabled={busy} onChange={(e) => void handleFile(e, 'logos', setLogoUrl)} className="mt-1 w-full text-xs" />
            {logoUrl ? <img src={logoUrl} alt="Логотип" className="mt-2 h-14 w-14 rounded-full border object-cover" /> : null}
          </div>
          <div>
            <label htmlFor="br-cover" className="block text-xs font-semibold">Обложка / фото витрины</label>
            <input id="br-cover" type="file" accept="image/*" disabled={busy} onChange={(e) => void handleFile(e, 'products', setCoverUrl)} className="mt-1 w-full text-xs" />
            {coverUrl ? <img src={coverUrl} alt="Обложка" className="mt-2 h-14 w-24 border object-cover" /> : null}
          </div>
          <div>
            <label htmlFor="br-qr" className="block text-xs font-semibold">Kaspi QR</label>
            <input id="br-qr" type="file" accept="image/*" disabled={busy} onChange={(e) => void handleFile(e, 'kaspi-qr', setKaspiQrDataUrl)} className="mt-1 w-full text-xs" />
            {kaspiQrDataUrl ? <img src={kaspiQrDataUrl} alt="Kaspi QR" className="mt-2 h-14 w-14 border object-contain bg-white" /> : null}
          </div>
        </div>
        <button type="submit" disabled={busy} className="bg-brand-500 px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50">
          {busy ? 'Сохранение…' : 'Сохранить страницу бренда'}
        </button>
      </form>
    </main>
  );
}
