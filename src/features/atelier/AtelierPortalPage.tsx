import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { generateAtelierTechSketchSvg } from '@/features/create/techSketchGenerator';
import { OrderTimeline, orderStatusLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import { formatMeasurementsList, formatSizingSummary } from '@/features/platform/measurementsHelper';
import { CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { getEffectiveUserRole, usePlatformStore } from '@/features/platform/platformStore';
import {
  ORDER_LIFECYCLE_STEPS,
  SAMMI_OWNER_EMAIL,
  averageRating,
  formatKzt,
  type CreateGarmentType,
  type OrderLifecycleStatus,
} from '@/features/platform/types';
import { uploadSammiImage } from '@/shared/lib/imageUpload';
import { Notice, StatusBadge } from '@/shared/ui/ui';

function normContact(v: string): string {
  const s = v.trim().toLowerCase();
  if (s.includes('@')) return s;
  const digits = s.replace(/\D+/g, '');
  return digits.length >= 9 ? digits : s;
}

export function AtelierPortalPage() {
  const ateliers = usePlatformStore((s) => s.ateliers);
  const activeAtelierId = usePlatformStore((s) => s.activeAtelierId);
  const setActiveAtelierId = usePlatformStore((s) => s.setActiveAtelierId);
  const orders = usePlatformStore((s) => s.orders);
  const fabrics = usePlatformStore((s) => s.fabrics);
  const tailoringRequests = usePlatformStore((s) => s.tailoringRequests);
  const materialCatalogRequests = usePlatformStore((s) => s.materialCatalogRequests);
  const fulfillAtelierMaterialCatalogRequest = usePlatformStore((s) => s.fulfillAtelierMaterialCatalogRequest);
  const atelierRespondRequestRemote = usePlatformStore((s) => s.atelierRespondRequestRemote);
  const users = usePlatformStore((s) => s.users);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const cloudConnected = usePlatformStore((s) => s.cloudConnected);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);
  const signOutCreateUser = usePlatformStore((s) => s.signOutCreateUser);
  const atelierDecideOrder = usePlatformStore((s) => s.atelierDecideOrder);
  const updateOrderFulfillmentStatus = usePlatformStore((s) => s.updateOrderFulfillmentStatus);
  const verifyPaymentReceived = usePlatformStore((s) => s.verifyPaymentReceived);
  const registerAtelierApplication = usePlatformStore((s) => s.registerAtelierApplication);
  const updateAtelierProfile = usePlatformStore((s) => s.updateAtelierProfile);

  const currentRole = getEffectiveUserRole(registeredUser, users);
  const isAdmin = currentRole === 'admin';

  // Partner login state
  const [loginContact, setLoginContact] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Scope visible ateliers cleanly (admin sees all; partner sees their own first)
  const visibleAteliers = useMemo(() => {
    if (isAdmin || !registeredUser) return ateliers;
    const me = normContact(registeredUser.contact);
    const owned = ateliers.filter(
      (a) =>
        (a.contactEmail && normContact(a.contactEmail) === me) ||
        (a.contactPhone && normContact(a.contactPhone) === me),
    );
    return owned.length > 0 ? owned : ateliers;
  }, [ateliers, isAdmin, registeredUser]);

  const activeAtelier =
    visibleAteliers.find((a) => a.id === activeAtelierId) ?? visibleAteliers[0] ?? null;
  const atelierOrders = activeAtelier ? orders.filter((o) => o.atelierId === activeAtelier.id) : [];

  const canEditActiveAtelier = useMemo(() => {
    if (!activeAtelier || !registeredUser) return false;
    if (isAdmin) return true;
    const me = normContact(registeredUser.contact);
    return (
      (activeAtelier.contactEmail && normContact(activeAtelier.contactEmail) === me) ||
      (activeAtelier.contactPhone && normContact(activeAtelier.contactPhone) === me)
    );
  }, [activeAtelier, isAdmin, registeredUser]);

  const [tab, setTab] = useState<'orders' | 'profile' | 'register'>(
    ateliers.length === 0 ? 'register' : 'orders',
  );
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [offerPriceByReq, setOfferPriceByReq] = useState<Record<string, string>>({});
  const [offerDaysByReq, setOfferDaysByReq] = useState<Record<string, string>>({});
  const [offerNoteByReq, setOfferNoteByReq] = useState<Record<string, string>>({});
  const [offerBusyId, setOfferBusyId] = useState<string | null>(null);

  const incomingRequests = activeAtelier
    ? tailoringRequests.filter((r) => r.offers.some((o) => o.atelierId === activeAtelier.id))
    : [];
  const incomingCatalogRequests = activeAtelier
    ? materialCatalogRequests.filter((r) => r.atelierId === activeAtelier.id)
    : [];

  // Live Profile / Kaspi QR / Portfolio editor state
  const [editDesc, setEditDesc] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editTurnaround, setEditTurnaround] = useState('');
  const [editBasePrice, setEditBasePrice] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editKaspiPhone, setEditKaspiPhone] = useState('');
  const [editKaspiQr, setEditKaspiQr] = useState('');
  const [editIg, setEditIg] = useState('');
  const [editTt, setEditTt] = useState('');
  const [editTwoGis, setEditTwoGis] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editSpecs, setEditSpecs] = useState<CreateGarmentType[]>([]);
  const [matName, setMatName] = useState('');
  const [matCategory, setMatCategory] = useState<'fabric' | 'button' | 'zipper' | 'lace' | 'collar' | 'decor' | 'other'>('fabric');
  const [matPhoto, setMatPhoto] = useState('');
  const [newPortfolioTitle, setNewPortfolioTitle] = useState('');
  const [uploadBusy, setUploadBusy] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!activeAtelier) return;
    setEditDesc(activeAtelier.description);
    setEditCity(activeAtelier.city);
    setEditTurnaround(activeAtelier.turnaroundDays);
    setEditBasePrice(String(activeAtelier.baseTailoringKzt));
    setEditPhone(activeAtelier.contactPhone);
    setEditKaspiPhone(activeAtelier.kaspiPhone ?? '');
    setEditKaspiQr(activeAtelier.kaspiQrDataUrl ?? '');
    setEditIg(activeAtelier.instagramUrl ?? '');
    setEditTt(activeAtelier.tiktokUrl ?? '');
    setEditTwoGis(activeAtelier.twoGisUrl ?? '');
    setEditAddress(activeAtelier.address ?? '');
    setEditSpecs(activeAtelier.specializations);
  }, [activeAtelier?.id]);

  // Registration form for new real atelier / manufacturer
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<'atelier' | 'manufacturer' | 'designer'>('atelier');
  const [orgCity, setOrgCity] = useState('Алматы');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgEmail, setOrgEmail] = useState(registeredUser?.contact.includes('@') ? registeredUser.contact : '');
  const [orgPhone, setOrgPhone] = useState(
    registeredUser && !registeredUser.contact.includes('@') ? registeredUser.contact : '',
  );
  const [kaspiPhone, setKaspiPhone] = useState('');
  const [kaspiQrDataUrl, setKaspiQrDataUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [portfolioImage, setPortfolioImage] = useState('');
  const [orgTurnaround, setOrgTurnaround] = useState('5–7 дней');
  const [orgBasePrice, setOrgBasePrice] = useState('12000');
  const [orgSpecs, setOrgSpecs] = useState<CreateGarmentType[]>(['coat', 'hoodie', 'shirt']);
  const [regSuccess, setRegSuccess] = useState<string | null>(null);

  function toggleSpec(id: CreateGarmentType) {
    setOrgSpecs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleEditSpec(id: CreateGarmentType) {
    setEditSpecs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handlePartnerLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    if (!loginContact.trim() || loginPassword.trim().length < 6) {
      setLoginError('Укажите email/телефон и пароль (минимум 6 символов).');
      return;
    }
    setLoginBusy(true);
    try {
      await authLoginRemote({ contact: loginContact.trim(), password: loginPassword });
      setLoginPassword('');
      setTab('orders');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Не удалось войти. Проверьте контакт и пароль.');
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleUploadImage(
    e: ChangeEvent<HTMLInputElement>,
    folder: 'portfolio' | 'kaspi-qr',
    setter: (url: string) => void,
  ) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setUploadBusy(true);
    try {
      const url = await uploadSammiImage(file, folder);
      setter(url);
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  }

  async function handleAddPortfolioPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/') || !activeAtelier) return;
    setUploadBusy(true);
    try {
      const url = await uploadSammiImage(file, 'portfolio');
      const nextPortfolio = [
        ...activeAtelier.portfolio,
        {
          title: newPortfolioTitle.trim() || `Работа #${activeAtelier.portfolio.length + 1}`,
          image: url,
          category: 'Портфолио',
        },
      ];
      updateAtelierProfile(activeAtelier.id, { portfolio: nextPortfolio });
      setNewPortfolioTitle('');
      setProfileNotice('Фото работы загружено в облако и добавлено в портфолио!');
    } finally {
      setUploadBusy(false);
      e.target.value = '';
    }
  }

  function handleRemovePortfolioPhoto(idx: number) {
    if (!activeAtelier) return;
    const nextPortfolio = activeAtelier.portfolio.filter((_, i) => i !== idx);
    updateAtelierProfile(activeAtelier.id, { portfolio: nextPortfolio });
    setProfileNotice('Фото удалено из портфолио.');
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!activeAtelier) return;
    updateAtelierProfile(activeAtelier.id, {
      description: editDesc.trim() || activeAtelier.description,
      city: editCity.trim() || activeAtelier.city,
      turnaroundDays: editTurnaround.trim() || activeAtelier.turnaroundDays,
      baseTailoringKzt: Number(editBasePrice) || activeAtelier.baseTailoringKzt,
      contactPhone: editPhone.trim() || activeAtelier.contactPhone,
      kaspiPhone: editKaspiPhone.trim() || undefined,
      kaspiQrDataUrl: editKaspiQr || undefined,
      instagramUrl: editIg.trim() || undefined,
      tiktokUrl: editTt.trim() || undefined,
      twoGisUrl: editTwoGis.trim() || undefined,
      address: editAddress.trim() || undefined,
      specializations: editSpecs.length > 0 ? editSpecs : activeAtelier.specializations,
    });
    setProfileNotice('Профиль ателье и реквизиты Kaspi сохранены в облачной базе!');
  }

  function handleRegister(e: FormEvent) {
    e.preventDefault();
    if (!orgName.trim() || !orgDesc.trim() || !orgEmail.trim()) return;
    const created = registerAtelierApplication({
      name: orgName.trim(),
      type: orgType,
      city: orgCity.trim() || 'Алматы',
      country: 'Казахстан',
      description: orgDesc.trim(),
      specializations: orgSpecs.length > 0 ? orgSpecs : ['tshirt', 'hoodie'],
      turnaroundDays: orgTurnaround.trim() || '5–7 дней',
      baseTailoringKzt: Number(orgBasePrice) || 12000,
      portfolio: portfolioImage
        ? [{ title: 'Работа ателье', image: portfolioImage, category: 'Портфолио' }]
        : [],
      contactEmail: orgEmail.trim(),
      contactPhone: orgPhone.trim() || '+7 (700) 000-00-00',
      kaspiPhone: kaspiPhone.trim() || orgPhone.trim() || undefined,
      kaspiQrDataUrl: kaspiQrDataUrl || undefined,
      instagramUrl: instagramUrl.trim() || undefined,
      tiktokUrl: tiktokUrl.trim() || undefined,
    });
    setRegSuccess(
      `Заявка «${created.name}» отправлена в облачную базу на проверку администратору (${SAMMI_OWNER_EMAIL}). После одобрения ателье сразу появится в CREATE при нажатии «Готово».`,
    );
    setOrgName('');
    setOrgDesc('');
    setOrgEmail('');
    setOrgPhone('');
    setKaspiPhone('');
    setKaspiQrDataUrl('');
    setInstagramUrl('');
    setTiktokUrl('');
    setPortfolioImage('');
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
              ATELIER · Кабинет ателье и производителей
            </p>
            {cloudConnected ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Онлайн-синхронизация
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">
            {activeAtelier ? activeAtelier.name : 'Подключение ателье-партнёров'}
          </h1>
          {activeAtelier ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-600">
              <span>{activeAtelier.city}, {activeAtelier.country}</span>
              <span>·</span>
              <StatusBadge tone={activeAtelier.verificationStatus}>
                {activeAtelier.verificationStatus === 'approved'
                  ? 'Одобрено администратором'
                  : activeAtelier.verificationStatus === 'pending'
                    ? 'На проверке администратора'
                    : 'Отклонено'}
              </StatusBadge>
            </div>
          ) : (
            <p className="mt-2 text-sm text-gray-600">
              На SAMMI отображаются только реальные ателье после выдачи прав главным администратором (для сотрудничества напишите на{' '}
              <a href={`mailto:${SAMMI_OWNER_EMAIL}`} className="font-semibold text-brand-600 underline">
                {SAMMI_OWNER_EMAIL}
              </a>
              ).
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {visibleAteliers.length > 0 && activeAtelier ? (
            <label className="space-y-1 text-xs">
              <span className="block font-semibold uppercase tracking-wider text-gray-600">Выбрать организацию</span>
              <select
                value={activeAtelier.id}
                onChange={(e) => setActiveAtelierId(e.target.value)}
                className="border border-gray-200 bg-paper px-3.5 py-2.5 text-sm font-medium"
              >
                {visibleAteliers.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.verificationStatus === 'approved' ? 'Активно' : a.verificationStatus === 'pending' ? 'Проверка' : 'Отклонено'})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {registeredUser ? (
            <div className="flex items-center gap-2 border border-gray-200 bg-paper px-3 py-2 text-xs">
              <span className="text-gray-600">
                Вы вошли: <strong className="text-ink">{registeredUser.contact}</strong>
              </span>
              <button type="button" onClick={() => signOutCreateUser()} className="text-brand-600 underline">
                Выйти
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Partner quick sign-in banner if not logged in */}
      {!registeredUser ? (
        <section className="mt-6 border border-brand-500/40 bg-paper p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                Вход для приглашённых ателье и партнёров
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-ink">
                Войти в кабинет партнёра
              </h2>
              <p className="mt-1 text-xs text-gray-600">
                Если администратор SAMMI уже выдал вам права партнёра, введите ваш email или телефон и пароль
                (при самом первом входе введите желаемый пароль от 6 символов — он закрепится за вашим кабинетом).
              </p>
            </div>
            <form onSubmit={handlePartnerLogin} className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
              <div>
                <label htmlFor="at-login-contact" className="block text-[11px] font-semibold text-gray-700">Email или телефон</label>
                <input
                  id="at-login-contact"
                  required
                  value={loginContact}
                  onChange={(e) => setLoginContact(e.target.value)}
                  placeholder="partner@mail.ru или +7701..."
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs sm:w-48"
                />
              </div>
              <div>
                <label htmlFor="at-login-pass" className="block text-[11px] font-semibold text-gray-700">Пароль</label>
                <input
                  id="at-login-pass"
                  type="password"
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="От 6 символов"
                  className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2 text-xs sm:w-40"
                />
              </div>
              <button
                type="submit"
                disabled={loginBusy}
                className="bg-brand-500 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
              >
                {loginBusy ? 'Вход…' : 'Войти'}
              </button>
            </form>
          </div>
          {loginError ? <div className="mt-3"><Notice kind="error">{loginError}</Notice></div> : null}
        </section>
      ) : null}

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'orders' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          Заявки и заказы ({atelierOrders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'profile' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          О компании, Kaspi и портфолио
        </button>
        <button
          type="button"
          onClick={() => setTab('register')}
          className={`border px-4 py-2.5 text-sm font-medium ${tab === 'register' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper'}`}
        >
          + Регистрация ателье
        </button>
      </div>

      {/* TAB 1: ORDERS */}
      {tab === 'orders' ? (
        <section className="mt-6 space-y-6">
          {!activeAtelier ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Зарегистрированных ателье пока нет. Перейдите во вкладку «+ Регистрация ателье» или войдите как партнёр.
            </div>
          ) : (
            <>
              {activeAtelier.verificationStatus !== 'approved' ? (
                <Notice kind="info">
                  Организация ожидает проверки администратора ({SAMMI_OWNER_EMAIL}). После одобрения вы начнёте получать заказы из CREATE.
                </Notice>
              ) : null}

              {incomingCatalogRequests.length > 0 ? (
                <div className="space-y-3 border border-amber-300/70 bg-amber-50/40 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-ink">
                      📦 Запросы каталога материалов от клиентов ({incomingCatalogRequests.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('profile')}
                      className="border border-ink bg-paper px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink hover:text-paper"
                    >
                      Загрузить ткани в профиль →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {incomingCatalogRequests.map((mreq) => (
                      <div key={mreq.id} className="flex flex-wrap items-center justify-between gap-2 border border-gray-200 bg-paper p-3">
                        <div>
                          <p className="font-semibold text-ink">
                            {mreq.garmentTitle} · <span className="font-normal text-gray-600">{mreq.buyerContact}</span>
                          </p>
                          {mreq.note ? <p className="text-[11px] text-gray-600">{mreq.note}</p> : null}
                        </div>
                        {mreq.status === 'fulfilled' ? (
                          <span className="border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                            ✓ Каталог отправлен
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => fulfillAtelierMaterialCatalogRequest(mreq.id)}
                            className="bg-ink px-3 py-1.5 text-[11px] font-semibold text-paper hover:bg-brand-500"
                          >
                            Отметить как отправленный
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {incomingRequests.length > 0 ? (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold">
                    Входящие заявки из CREATE ({incomingRequests.length})
                  </h2>
                  {incomingRequests.map((req) => {
                    const myOffer = req.offers.find((o) => o.atelierId === activeAtelier.id);
                    const mList = req.design?.sizing?.custom ? formatMeasurementsList(req.design.sizing.custom) : [];
                    const matchedFabric = fabrics.find((f) => f.id === req.design.fabricId) ?? {
                      id: req.design.fabricId,
                      name: req.fabricName,
                      shadeName: req.fabricShade,
                      colorFamily: 'black' as const,
                      colorFamilyLabel: 'Чёрный',
                      hex: '#222222',
                      secondaryHex: '#444444',
                      materialType: 'Хлопок' as const,
                      composition: 'По согласованию',
                      weightGsm: 240,
                      texturePattern: 'plain' as const,
                      notes: '',
                      priceDeltaKzt: 0,
                      active: true,
                    };
                    const techSketchSvg = generateAtelierTechSketchSvg({
                      garmentType: req.design.garmentType,
                      title: req.design.title,
                      fabric: matchedFabric,
                      details: req.design.details,
                      placedDetails: req.design.placedDetails,
                      measurements: req.design.sizing?.custom,
                    });
                    const inside = req.design.details.insideSpecs;
                    return (
                      <article key={req.id} className="space-y-3 border border-brand-500/40 bg-paper p-5 text-xs">
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-100 pb-3">
                          <div>
                            <p className="font-semibold uppercase tracking-wider text-brand-500">
                              Заявка {req.requestNumber} · {req.city}
                            </p>
                            <h3 className="mt-0.5 font-display text-xl font-bold text-ink">{req.design.title}</h3>
                            <p className="text-gray-600">
                              Клиент: <strong>{req.buyerName}</strong> · Ткань: {req.fabricName} ({req.fabricShade})
                            </p>
                          </div>
                          <span className="border border-gray-200 bg-milk px-2.5 py-1 font-semibold">
                            {myOffer?.status === 'pending'
                              ? 'Ожидает вашего ответа'
                              : myOffer?.status === 'offered'
                                ? `Вы предложили ${formatKzt(myOffer.proposedPriceKzt ?? 0)}`
                                : myOffer?.status === 'selected'
                                  ? '✓ Клиент выбрал ваше ателье'
                                  : myOffer?.status === 'closed'
                                    ? 'Закрыто (выбрано другое ателье)'
                                    : 'Вы отказались'}
                          </span>
                        </div>

                        {/* Technical Atelier Flat Sketch (Front / Back / Inside) */}
                        <div className="space-y-2 border border-gray-200 bg-milk/70 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-ink">
                              📐 Технический эскиз для пошива (Спереди · Сзади · Изнанка)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const blob = new Blob([techSketchSvg], { type: 'image/svg+xml;charset=utf-8' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `sammi-tech-sketch-${req.requestNumber}.svg`;
                                a.click();
                                URL.revokeObjectURL(url);
                              }}
                              className="border border-gray-300 bg-paper px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-ink"
                            >
                              ⬇ Скачать эскиз (SVG)
                            </button>
                          </div>
                          <div
                            className="overflow-x-auto border border-gray-200 bg-white p-1"
                            // Safe deterministic SVG generated from structured garment specs
                            dangerouslySetInnerHTML={{ __html: techSketchSvg }}
                          />
                          {inside ? (
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              {inside.liningFabric ? (
                                <span className="border border-gray-200 bg-paper px-2 py-0.5">
                                  Изнанка: <strong>{inside.liningFabric}</strong>
                                </span>
                              ) : null}
                              {inside.innerPocket && inside.innerPocket !== 'none' ? (
                                <span className="border border-gray-200 bg-paper px-2 py-0.5">
                                  Внутренний карман: <strong>{inside.innerPocket}</strong>
                                </span>
                              ) : null}
                              {inside.labelType && inside.labelType !== 'none' ? (
                                <span className="border border-gray-200 bg-paper px-2 py-0.5">
                                  Бирка: <strong>{inside.labelType === 'custom_name' ? inside.labelCustomText || 'Свой текст' : inside.labelType}</strong>
                                </span>
                              ) : null}
                              {inside.seamFinish ? (
                                <span className="border border-gray-200 bg-paper px-2 py-0.5">
                                  Швы: <strong>{inside.seamFinish}</strong>
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        {mList.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {mList.map((m) => (
                              <span key={m.label} className="bg-milk px-2 py-1 text-[11px]">
                                {m.label}: <strong>{m.value}</strong>
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {myOffer?.status === 'pending' ? (
                          <div className="grid gap-2 border-t border-gray-100 pt-3 sm:grid-cols-4">
                            <input
                              type="number"
                              min={1000}
                              placeholder="Ваша цена (₸)"
                              value={offerPriceByReq[req.id] ?? String(activeAtelier.baseTailoringKzt + 15000)}
                              onChange={(e) => setOfferPriceByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                              className="border border-gray-200 bg-milk px-3 py-2"
                            />
                            <input
                              placeholder="Срок (напр. 5–7 дней)"
                              value={offerDaysByReq[req.id] ?? activeAtelier.turnaroundDays}
                              onChange={(e) => setOfferDaysByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                              className="border border-gray-200 bg-milk px-3 py-2"
                            />
                            <input
                              placeholder="Комментарий клиенту"
                              value={offerNoteByReq[req.id] ?? ''}
                              onChange={(e) => setOfferNoteByReq((p) => ({ ...p, [req.id]: e.target.value }))}
                              className="border border-gray-200 bg-milk px-3 py-2"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={offerBusyId === req.id}
                                onClick={async () => {
                                  setOfferBusyId(req.id);
                                  try {
                                    await atelierRespondRequestRemote({
                                      requestId: req.id,
                                      atelierId: activeAtelier.id,
                                      decision: 'offer',
                                      proposedPriceKzt:
                                        Number(offerPriceByReq[req.id]) || activeAtelier.baseTailoringKzt + 15000,
                                      proposedTurnaroundDays: offerDaysByReq[req.id] || activeAtelier.turnaroundDays,
                                      note: offerNoteByReq[req.id] || undefined,
                                    });
                                  } finally {
                                    setOfferBusyId(null);
                                  }
                                }}
                                className="flex-1 bg-brand-500 px-3 py-2 font-semibold text-paper hover:bg-brand-600 disabled:opacity-50"
                              >
                                Предложить
                              </button>
                              <button
                                type="button"
                                disabled={offerBusyId === req.id}
                                onClick={async () => {
                                  setOfferBusyId(req.id);
                                  try {
                                    await atelierRespondRequestRemote({
                                      requestId: req.id,
                                      atelierId: activeAtelier.id,
                                      decision: 'reject',
                                      rejectionReason: 'Нет свободного окна',
                                    });
                                  } finally {
                                    setOfferBusyId(null);
                                  }
                                }}
                                className="border border-danger px-3 py-2 text-danger disabled:opacity-50"
                              >
                                Отказать
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : null}

              {atelierOrders.length === 0 ? (
                <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
                  Поступивших заказов для «{activeAtelier.name}» пока нет.
                </div>
              ) : (
                atelierOrders.map((order) => {
                  const mList = order.customDesign?.sizing.custom
                    ? formatMeasurementsList(order.customDesign.sizing.custom)
                    : [];
                  const placedList = order.customDesign?.placedDetails ?? [];
                  return (
                  <article key={order.id} className="space-y-4 border border-gray-200 bg-paper p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                      <div>
                        <h2 className="font-display text-2xl font-bold">{order.orderNumber}</h2>
                        <p className="mt-1 text-xs text-gray-600">
                          Покупатель: <strong>{order.buyerName}</strong> · {order.buyerPhone} · {order.deliveryCity}
                          {order.deliveryAddress ? ` (${order.deliveryAddress})` : ''}
                        </p>
                        {order.authorAge ? (
                          <p className="mt-0.5 text-[11px] text-gray-700">
                            Возраст автора: <strong>{order.authorAge} лет</strong>
                            {order.parentPhone
                              ? ` · Родитель: ${order.parentName || 'представитель'} (${order.parentPhone})`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-lg font-bold">{formatKzt(order.totalKzt)}</p>
                        <p className="text-xs text-gray-600">
                          Оплата: <strong>{paymentStatusLabel(order.paymentStatus)}</strong>
                        </p>
                        <p className="text-xs text-brand-600">{orderStatusLabel(order.fulfillmentStatus)}</p>
                      </div>
                    </div>

                    {order.customDesign ? (
                      <div className="grid gap-4 bg-milk p-4 text-xs md:grid-cols-3">
                        <div className="space-y-1.5">
                          <p className="font-semibold uppercase text-gray-600">Дизайн и пожелания</p>
                          <p className="font-semibold text-ink">{order.customDesign.title}</p>
                          <p className="text-gray-700">{order.customDesign.prompt}</p>
                          {order.customDesign.referenceImageUrl ? (
                            <a
                              href={order.customDesign.referenceImageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-block pt-1"
                            >
                              <img
                                src={order.customDesign.referenceImageUrl}
                                alt="Референс клиента"
                                className="h-24 w-24 border border-gray-200 object-cover"
                              />
                              <span className="mt-1 block text-[10px] text-brand-600 underline">Открыть референс ↗</span>
                            </a>
                          ) : null}
                        </div>
                        <div className="space-y-1.5">
                          <p className="font-semibold uppercase text-gray-600">Ткань и детали</p>
                          <p className="font-medium text-ink">
                            {order.customDesign.fabricName} ({order.customDesign.fabricShade})
                          </p>
                          <p className="text-gray-600">{order.customDesign.fabricComposition}</p>
                          <p className="text-gray-700">
                            Силуэт: {order.customDesign.details.fit} · Длина: {order.customDesign.details.length} ·
                            Рукав: {order.customDesign.details.sleeves} · Воротник: {order.customDesign.details.collar}
                          </p>
                          {order.customDesign.details.laceZones && order.customDesign.details.laceZones.length > 0 ? (
                            <p className="text-brand-700">
                              Кружево: {order.customDesign.details.laceZones.join(', ')}
                            </p>
                          ) : null}
                          {placedList.length > 0 ? (
                            <div className="pt-1">
                              <p className="font-semibold text-gray-700">3D-детали ({placedList.length}):</p>
                              <ul className="mt-0.5 list-disc pl-4 text-gray-700">
                                {placedList.map((d) => (
                                  <li key={d.id}>
                                    {d.label} ({d.nz >= 0 ? 'спереди' : 'сзади'}{d.colorHex ? `, цвет ${d.colorHex}` : ''})
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                        <div className="space-y-1.5">
                          <p className="font-semibold uppercase text-gray-600">Точные мерки клиента (см)</p>
                          {mList.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {mList.map((m) => (
                                <span
                                  key={m.label}
                                  className="border border-brand-200 bg-paper px-2 py-1 text-[11px] font-medium text-ink"
                                >
                                  {m.label}: <strong>{m.value}</strong>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-gray-700">{formatSizingSummary(order.customDesign.sizing)}</p>
                          )}
                        </div>
                      </div>
                    ) : null}

                    <OrderTimeline status={order.fulfillmentStatus} />

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                      {order.paymentStatus === 'pending_verification' || order.paymentStatus === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => verifyPaymentReceived(order.id)}
                          className="border border-brand-500 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-600 hover:bg-brand-100"
                        >
                          Подтвердить получение перевода Kaspi
                        </button>
                      ) : null}

                      {order.atelierDecision === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => atelierDecideOrder(order.id, 'accepted')}
                            className="bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-500"
                          >
                            Принять заказ
                          </button>
                          <input
                            placeholder="Причина отклонения"
                            value={rejectReason[order.id] ?? ''}
                            onChange={(e) => setRejectReason((prev) => ({ ...prev, [order.id]: e.target.value }))}
                            className="border border-gray-200 bg-milk px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => atelierDecideOrder(order.id, 'rejected', rejectReason[order.id] || 'Отклонено')}
                            className="border border-danger px-3 py-1.5 text-xs text-danger"
                          >
                            Отклонить
                          </button>
                        </div>
                      ) : order.atelierDecision === 'rejected' ? (
                        <p className="text-xs text-danger">Отклонён: {order.atelierRejectionReason}</p>
                      ) : (
                        <select
                          aria-label="Статус изготовления"
                          value={order.fulfillmentStatus}
                          onChange={(e) => updateOrderFulfillmentStatus(order.id, e.target.value as OrderLifecycleStatus)}
                          className="border border-ink bg-milk px-3 py-2 text-xs font-medium"
                        >
                          {ORDER_LIFECYCLE_STEPS.map((st) => (
                            <option key={st.key} value={st.key}>{st.label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </article>
                  );
                })
              )}
            </>
          )}
        </section>
      ) : null}

      {/* TAB 2: PROFILE + LIVE EDITOR + PORTFOLIO */}
      {tab === 'profile' ? (
        <section className="mt-6 space-y-5">
          {profileNotice ? <Notice kind="success">{profileNotice}</Notice> : null}
          {!activeAtelier ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              Сначала зарегистрируйте организацию во вкладке «+ Регистрация ателье».
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-4 border border-gray-200 bg-paper p-6 text-sm lg:col-span-5">
                <h2 className="font-display text-2xl font-bold">{activeAtelier.name}</h2>
                {canEditActiveAtelier ? (
                  <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
                    <div>
                      <label htmlFor="ed-desc" className="block font-semibold">Описание и специализация</label>
                      <textarea
                        id="ed-desc"
                        rows={3}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ed-city" className="block font-semibold">Город</label>
                        <input id="ed-city" value={editCity} onChange={(e) => setEditCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor="ed-days" className="block font-semibold">Срок пошива</label>
                        <input id="ed-days" value={editTurnaround} onChange={(e) => setEditTurnaround(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor="ed-price" className="block font-semibold">Базовая цена (₸)</label>
                        <input id="ed-price" type="number" value={editBasePrice} onChange={(e) => setEditBasePrice(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor="ed-phone" className="block font-semibold">Телефон</label>
                        <input id="ed-phone" type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ed-kaspi" className="block font-semibold">Номер Kaspi для оплаты</label>
                      <input id="ed-kaspi" type="tel" value={editKaspiPhone} onChange={(e) => setEditKaspiPhone(e.target.value)} placeholder="+7 (701) ..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                    </div>
                    <div>
                      <label htmlFor="ed-qr" className="block font-semibold">Kaspi QR (загрузить картинку)</label>
                      <input
                        id="ed-qr"
                        type="file"
                        accept="image/*"
                        disabled={uploadBusy}
                        onChange={(e) => void handleUploadImage(e, 'kaspi-qr', setEditKaspiQr)}
                        className="mt-1 w-full text-xs"
                      />
                      {editKaspiQr ? (
                        <img src={editKaspiQr} alt="Kaspi QR" className="mt-2 h-28 w-28 border border-gray-200 object-contain bg-white p-1" />
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ed-ig" className="block font-semibold">Instagram</label>
                        <input id="ed-ig" type="url" value={editIg} onChange={(e) => setEditIg(e.target.value)} placeholder="https://instagram.com/..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor="ed-tt" className="block font-semibold">TikTok</label>
                        <input id="ed-tt" type="url" value={editTt} onChange={(e) => setEditTt(e.target.value)} placeholder="https://tiktok.com/@..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ed-addr" className="block font-semibold">Адрес мастерской</label>
                        <input id="ed-addr" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} placeholder="Улица, дом" className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                      <div>
                        <label htmlFor="ed-2gis" className="block font-semibold">Ссылка на 2GIS</label>
                        <input id="ed-2gis" type="url" value={editTwoGis} onChange={(e) => setEditTwoGis(e.target.value)} placeholder="https://2gis.kz/..." className="mt-1 w-full border border-gray-200 bg-milk px-3 py-2" />
                      </div>
                    </div>
                    <div>
                      <p className="font-semibold">Специализация</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {CREATE_GARMENT_OPTIONS.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => toggleEditSpec(g.id)}
                            className={`border px-2 py-1 text-[11px] ${
                              editSpecs.includes(g.id) ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700' : 'border-gray-200 bg-milk'
                            }`}
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={uploadBusy}
                      className="w-full bg-brand-500 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
                    >
                      {uploadBusy ? 'Загрузка фото…' : 'Сохранить профиль ателье'}
                    </button>
                  </form>
                ) : (
                  <>
                    <p className="text-gray-800">{activeAtelier.description}</p>
                    <dl className="divide-y divide-gray-100">
                      <div className="flex justify-between py-2"><dt className="text-gray-600">Рейтинг</dt><dd>{averageRating(activeAtelier.reviews) ?? 'Нет отзывов'}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-gray-600">Срок пошива</dt><dd>{activeAtelier.turnaroundDays}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-gray-600">Базовая работа</dt><dd>{formatKzt(activeAtelier.baseTailoringKzt)}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-gray-600">Kaspi получатель</dt><dd>{activeAtelier.kaspiPhone ?? 'Не указан'}</dd></div>
                      <div className="flex justify-between py-2"><dt className="text-gray-600">Контакты</dt><dd>{activeAtelier.contactPhone} · {activeAtelier.contactEmail}</dd></div>
                    </dl>
                    <div className="flex gap-3 text-xs">
                      {activeAtelier.instagramUrl ? <a href={activeAtelier.instagramUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">Instagram ↗</a> : null}
                      {activeAtelier.tiktokUrl ? <a href={activeAtelier.tiktokUrl} target="_blank" rel="noreferrer" className="text-brand-600 underline">TikTok ↗</a> : null}
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-4 border border-gray-200 bg-paper p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold">Портфолио работ ({activeAtelier.portfolio.length})</h2>
                </div>

                {canEditActiveAtelier ? (
                  <div className="flex flex-wrap items-end gap-2 border border-dashed border-brand-300 bg-milk p-3 text-xs">
                    <div className="flex-1 min-w-[160px]">
                      <label htmlFor="port-title" className="block font-semibold text-gray-700">Подпись к работе</label>
                      <input
                        id="port-title"
                        value={newPortfolioTitle}
                        onChange={(e) => setNewPortfolioTitle(e.target.value)}
                        placeholder="Например: Шерстяное пальто на заказ"
                        className="mt-1 w-full border border-gray-200 bg-paper px-3 py-1.5"
                      />
                    </div>
                    <label className="cursor-pointer bg-ink px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-500">
                      {uploadBusy ? 'Загрузка…' : '+ Добавить фото работы'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadBusy}
                        onChange={(e) => void handleAddPortfolioPhoto(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                ) : null}

                {activeAtelier.portfolio.length === 0 ? (
                  <p className="text-sm text-gray-600">Фотографии работ пока не загружены.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {activeAtelier.portfolio.map((item, idx) => (
                      <figure key={`${item.image}-${idx}`} className="relative border border-gray-200 bg-milk">
                        <img src={item.image} alt={item.title} className="aspect-[3/4] w-full object-cover" />
                        <figcaption className="flex items-center justify-between gap-2 p-3 text-sm font-medium">
                          <span>{item.title}</span>
                          {canEditActiveAtelier ? (
                            <button
                              type="button"
                              onClick={() => handleRemovePortfolioPhoto(idx)}
                              className="text-xs text-danger underline"
                            >
                              Удалить
                            </button>
                          ) : null}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}

                {/* Atelier Materials & Details Catalog (linked directly to CREATE matching!) */}
                <div className="mt-6 space-y-3 border-t border-gray-200 pt-5">
                  <h3 className="font-display text-xl font-bold">
                    Каталог материалов и деталей ({(activeAtelier.materials ?? []).length})
                  </h3>
                  <p className="text-xs text-gray-600">
                    Материалы в наличии напрямую участвуют в подборе вашего ателье в CREATE.
                  </p>
                  {canEditActiveAtelier ? (
                    <div className="grid gap-2 border border-dashed border-brand-500/40 bg-milk p-3 text-xs sm:grid-cols-4">
                      <input
                        placeholder="Название (напр. Бордовый шёлк)"
                        value={matName}
                        onChange={(e) => setMatName(e.target.value)}
                        className="border border-gray-200 bg-paper px-2.5 py-1.5 sm:col-span-2"
                      />
                      <select
                        value={matCategory}
                        onChange={(e) => setMatCategory(e.target.value as typeof matCategory)}
                        className="border border-gray-200 bg-paper px-2 py-1.5"
                      >
                        <option value="fabric">Ткань</option>
                        <option value="lace">Кружево</option>
                        <option value="button">Пуговицы</option>
                        <option value="zipper">Молнии</option>
                        <option value="collar">Воротники</option>
                        <option value="decor">Декор</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!matName.trim()) return;
                          const next = [
                            ...(activeAtelier.materials ?? []),
                            {
                              id: `mat-${Date.now().toString(36)}`,
                              name: matName.trim(),
                              category: matCategory,
                              photoUrl: matPhoto || undefined,
                              inStock: true,
                            },
                          ];
                          updateAtelierProfile(activeAtelier.id, { materials: next });
                          setMatName('');
                          setMatPhoto('');
                          setProfileNotice('Материал добавлен в каталог ателье и связан с CREATE.');
                        }}
                        className="bg-brand-500 px-3 py-1.5 font-semibold text-paper hover:bg-brand-600"
                      >
                        + Добавить
                      </button>
                    </div>
                  ) : null}
                  {(activeAtelier.materials ?? []).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {(activeAtelier.materials ?? []).map((m) => (
                        <span key={m.id} className="inline-flex items-center gap-2 border border-gray-200 bg-milk px-2.5 py-1 text-xs">
                          <span className="font-medium text-ink">{m.name}</span>
                          {canEditActiveAtelier ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateAtelierProfile(activeAtelier.id, {
                                  materials: (activeAtelier.materials ?? []).filter((x) => x.id !== m.id),
                                })
                              }
                              className="text-danger"
                            >
                              ×
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: REGISTER REAL ATELIER */}
      {tab === 'register' ? (
        <section className="mt-6 max-w-2xl border border-gray-200 bg-paper p-6">
          <h2 className="font-display text-2xl font-bold">Регистрация ателье или производителя</h2>
          <p className="mt-1 text-sm text-gray-600">
            Укажите реальные данные организации и реквизиты Kaspi. Заявка сохраняется в облаке и поступает администратору на проверку.
          </p>
          {regSuccess ? <div className="mt-4"><Notice kind="success">{regSuccess}</Notice></div> : null}

          <form onSubmit={handleRegister} className="mt-5 space-y-4 text-sm">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-name" className="block font-medium">Название организации *</label>
                <input id="at-name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-type" className="block font-medium">Тип</label>
                <select id="at-type" value={orgType} onChange={(e) => setOrgType(e.target.value as typeof orgType)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5">
                  <option value="atelier">Ателье</option>
                  <option value="manufacturer">Швейное производство</option>
                  <option value="designer">Дизайнер</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="at-desc" className="block font-medium">Описание и специализация *</label>
              <textarea id="at-desc" rows={3} required value={orgDesc} onChange={(e) => setOrgDesc(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="at-city" className="block font-medium">Город</label>
                <input id="at-city" value={orgCity} onChange={(e) => setOrgCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-days" className="block font-medium">Срок пошива</label>
                <input id="at-days" value={orgTurnaround} onChange={(e) => setOrgTurnaround(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-price" className="block font-medium">Базовая работа (₸)</label>
                <input id="at-price" type="number" value={orgBasePrice} onChange={(e) => setOrgBasePrice(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="at-email" className="block font-medium">Email *</label>
                <input id="at-email" type="email" required value={orgEmail} onChange={(e) => setOrgEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-phone" className="block font-medium">Контактный телефон *</label>
                <input id="at-phone" type="tel" required value={orgPhone} onChange={(e) => setOrgPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-kaspi" className="block font-medium">Номер Kaspi для оплаты</label>
                <input id="at-kaspi" type="tel" value={kaspiPhone} onChange={(e) => setKaspiPhone(e.target.value)} placeholder="+7 (701) ..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-ig" className="block font-medium">Instagram</label>
                <input id="at-ig" type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
              <div>
                <label htmlFor="at-tt" className="block font-medium">TikTok</label>
                <input id="at-tt" type="url" value={tiktokUrl} onChange={(e) => setTiktokUrl(e.target.value)} placeholder="https://tiktok.com/@..." className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="at-port" className="block font-medium">Фото работы (портфолио)</label>
                <input
                  id="at-port"
                  type="file"
                  accept="image/*"
                  disabled={uploadBusy}
                  onChange={(e) => void handleUploadImage(e, 'portfolio', setPortfolioImage)}
                  className="mt-1 w-full text-xs"
                />
                {portfolioImage ? <img src={portfolioImage} alt="Превью работы" className="mt-2 h-20 w-20 border object-cover" /> : null}
              </div>
              <div>
                <label htmlFor="at-qr" className="block font-medium">Загрузить Kaspi QR</label>
                <input
                  id="at-qr"
                  type="file"
                  accept="image/*"
                  disabled={uploadBusy}
                  onChange={(e) => void handleUploadImage(e, 'kaspi-qr', setKaspiQrDataUrl)}
                  className="mt-1 w-full text-xs"
                />
                {kaspiQrDataUrl ? <img src={kaspiQrDataUrl} alt="Превью QR" className="mt-2 h-20 w-20 border object-contain bg-white" /> : null}
              </div>
            </div>

            <fieldset>
              <legend className="font-medium">Специализация по изделиям</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CREATE_GARMENT_OPTIONS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleSpec(g.id)}
                    className={`border px-3 py-1.5 text-xs ${
                      orgSpecs.includes(g.id) ? 'border-brand-500 bg-brand-50 text-brand-600 font-medium' : 'border-gray-200 bg-milk'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={uploadBusy}
              className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600 disabled:opacity-50"
            >
              {uploadBusy ? 'Загрузка изображений…' : 'Отправить заявку на проверку администратору'}
            </button>
          </form>
        </section>
      ) : null}
    </main>
  );
}
