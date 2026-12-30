import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { OrderQrBadge } from '@/features/orders/OrderQrBadge';
import { OrderTimeline, orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from '@/features/orders/OrderTimeline';
import {
  TAILORING_MEASUREMENT_FIELDS,
  formatMeasurementsList,
  formatSizingSummary,
} from '@/features/platform/measurementsHelper';
import { CREATE_GARMENT_OPTIONS } from '@/features/platform/platformData';
import { usePlatformStore } from '@/features/platform/platformStore';
import {
  STANDARD_SIZES,
  TAILORING_9_STEPS,
  formatKzt,
  getTailoringProgressStep,
  type CustomMeasurements,
  type StandardSize,
} from '@/features/platform/types';
import { localizeMeasurementLabel, useI18nStore, useT } from '@/shared/i18n/i18n';
import { uploadSammiImage } from '@/shared/lib/imageUpload';
import { isSupabaseConfigured } from '@/shared/lib/supabase';
import { Notice } from '@/shared/ui/ui';

type AccountTab = 'orders' | 'favorites' | 'designs' | 'sizes' | 'profile';

export function SammiAccountPage() {
  const t = useT();
  const lang = useI18nStore((s) => s.lang);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const activeTab = (params.get('tab') as AccountTab | null) ?? 'orders';
  const { user, signOut } = useAuth();

  const buyerProfile = usePlatformStore((s) => s.buyerProfile);
  const registeredUser = usePlatformStore((s) => s.registeredUser);
  const authLoginRemote = usePlatformStore((s) => s.authLoginRemote);
  const authRegisterRemote = usePlatformStore((s) => s.authRegisterRemote);
  const changePasswordRemote = usePlatformStore((s) => s.changePasswordRemote);
  const signOutCreateUser = usePlatformStore((s) => s.signOutCreateUser);
  const updateBuyerProfile = usePlatformStore((s) => s.updateBuyerProfile);
  const saveMeasurements = usePlatformStore((s) => s.saveMeasurements);
  const setActiveDesignToEdit = usePlatformStore((s) => s.setActiveDesignToEdit);
  const products = usePlatformStore((s) => s.products);
  const favorites = usePlatformStore((s) => s.favorites);
  const toggleFavorite = usePlatformStore((s) => s.toggleFavorite);
  const savedDesigns = usePlatformStore((s) => s.savedDesigns);
  const deleteDesignProject = usePlatformStore((s) => s.deleteDesignProject);
  const fabrics = usePlatformStore((s) => s.fabrics);
  const orders = usePlatformStore((s) => s.orders);
  const tailoringRequests = usePlatformStore((s) => s.tailoringRequests);
  const buyerSelectAtelierOfferRemote = usePlatformStore((s) => s.buyerSelectAtelierOfferRemote);
  const markKaspiTransferSent = usePlatformStore((s) => s.markKaspiTransferSent);

  // Cloud sign-in / registration when logged out
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authContact, setAuthContact] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authNickname, setAuthNickname] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Profile fields
  const [name, setName] = useState(buyerProfile.name || registeredUser?.nickname || '');
  const [email, setEmail] = useState(user?.email ?? buyerProfile.email);
  const [phone, setPhone] = useState(buyerProfile.phone);
  const [city, setCity] = useState(buyerProfile.city);
  const [gender, setGender] = useState<'female' | 'male'>(buyerProfile.gender ?? 'female');
  const [weightKg, setWeightKg] = useState<string>(buyerProfile.weightKg ? String(buyerProfile.weightKg) : '58');
  const [avatarBusy, setAvatarBusy] = useState(false);

  // Password change fields
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [selectBusyId, setSelectBusyId] = useState<string | null>(null);

  const [stdSize, setStdSize] = useState<StandardSize>(buyerProfile.savedStandardSize);
  const [measures, setMeasures] = useState<CustomMeasurements>(buyerProfile.savedMeasurements);

  useEffect(() => {
    setName(buyerProfile.name || registeredUser?.nickname || '');
    setEmail(user?.email ?? buyerProfile.email);
    setPhone(buyerProfile.phone);
    setCity(buyerProfile.city);
    setGender(buyerProfile.gender ?? 'female');
    setWeightKg(buyerProfile.weightKg ? String(buyerProfile.weightKg) : '');
    setStdSize(buyerProfile.savedStandardSize);
    setMeasures(buyerProfile.savedMeasurements);
  }, [buyerProfile, registeredUser?.nickname, user?.email]);

  function setTab(t: AccountTab) {
    setNotice(null);
    setParams({ tab: t });
  }

  async function handleAccountAuth(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (!authContact.trim() || authPassword.trim().length < 6) {
      setAuthError('Укажите email/телефон и пароль (от 6 символов).');
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await authLoginRemote({ contact: authContact.trim(), password: authPassword });
      } else {
        await authRegisterRemote({
          contact: authContact.trim(),
          password: authPassword,
          nickname: authNickname.trim() || authContact.trim(),
        });
      }
      setAuthPassword('');
      const nick = usePlatformStore.getState().registeredUser?.nickname || authContact.trim();
      setNotice(`Добро пожаловать, ${nick}! Ваш профиль и данные синхронизированы.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Не удалось выполнить вход. Проверьте данные.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleUploadAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setAvatarBusy(true);
    try {
      const url = await uploadSammiImage(file, 'avatars');
      updateBuyerProfile({ avatarUrl: url });
      setNotice('Фотография профиля обновлена.');
    } finally {
      setAvatarBusy(false);
      e.target.value = '';
    }
  }

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    const parsedWeight = Number(weightKg);
    updateBuyerProfile({
      name: name.trim() || 'Пользователь',
      email: email.trim(),
      phone: phone.trim(),
      city: city.trim() || 'Алматы',
      gender,
      weightKg: Number.isFinite(parsedWeight) && parsedWeight >= 25 ? parsedWeight : undefined,
    });
    setNotice('Данные профиля (никнейм, контакты, пол, вес) сохранены.');
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPassError(null);
    if (newPass.trim().length < 6) {
      setPassError('Новый пароль должен быть минимум 6 символов.');
      return;
    }
    setPassBusy(true);
    try {
      await changePasswordRemote({ currentPassword: currPass, newPassword: newPass });
      setCurrPass('');
      setNewPass('');
      setNotice('Пароль успешно изменён.');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Не удалось изменить пароль.');
    } finally {
      setPassBusy(false);
    }
  }

  function handleSaveMeasures(e: FormEvent) {
    e.preventDefault();
    const parsedWeight = Number(weightKg);
    updateBuyerProfile({
      gender,
      weightKg: Number.isFinite(parsedWeight) && parsedWeight >= 25 ? parsedWeight : undefined,
    });
    saveMeasurements(stdSize, measures);
    setNotice('Пол, рост, вес и параметры тела сохранены — 3D-манекен и персональная модель обновятся автоматически.');
  }

  async function handleAcceptOffer(requestId: string, atelierId: string) {
    setSelectBusyId(`${requestId}:${atelierId}`);
    try {
      const order = await buyerSelectAtelierOfferRemote({
        requestId,
        atelierId,
        deliveryMode: 'delivery',
      });
      setNotice(
        `Ателье выбрано! Остальные заявки закрыты. Создан заказ ${order.orderNumber} — оплатите его через Kaspi ниже.`,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Не удалось подтвердить выбор ателье.');
    } finally {
      setSelectBusyId(null);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header with Profile Avatar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-6">
        <div className="flex items-center gap-4">
          <label className="group relative cursor-pointer">
            {buyerProfile.avatarUrl ? (
              <img
                src={buyerProfile.avatarUrl}
                alt={registeredUser?.nickname || 'Профиль'}
                className="h-16 w-16 rounded-full border-2 border-brand-500/40 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3A2B24] text-[#D7A98C]">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
                </svg>
              </div>
            )}
            {registeredUser ? (
              <>
                <span className="absolute -bottom-1 -right-1 rounded-full bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-paper group-hover:bg-brand-500">
                  {avatarBusy ? '…' : t('acc_photo_badge')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarBusy}
                  onChange={(e) => void handleUploadAvatar(e)}
                  className="sr-only"
                />
              </>
            ) : null}
          </label>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">{t('acc_kicker')}</p>
            <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
              {registeredUser?.nickname || buyerProfile.name || t('acc_profile_default')}
            </h1>
            <p className="mt-0.5 text-xs text-gray-600">
              {registeredUser?.contact || user?.email || buyerProfile.email || ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link to="/create" className="bg-brand-500 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600">
            {t('cart_open_create')}
          </Link>
          {registeredUser ? (
            <button
              type="button"
              onClick={() => signOutCreateUser()}
              className="border border-gray-300 px-4 py-2.5 text-xs font-medium hover:border-ink"
            >
              {t('acc_sign_out')}
            </button>
          ) : null}
          {isSupabaseConfigured && user ? (
            <button type="button" onClick={() => void signOut()} className="border border-gray-300 px-4 py-2.5 text-xs">
              Выйти
            </button>
          ) : null}
        </div>
      </div>

      {/* Sign-in / Registration card when signed out */}
      {!registeredUser ? (
        <section className="mt-6 border border-brand-500/40 bg-paper p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">{t('acc_brand_kicker')}</p>
              <h2 className="mt-1 font-display text-xl font-bold">
                {authMode === 'login' ? t('acc_sign_in_title') : t('acc_register_title')}
              </h2>
            </div>
            <div className="flex gap-1 text-xs">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(null); }}
                className={`border px-3 py-1.5 font-semibold ${authMode === 'login' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
              >
                {t('acc_login')}
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthError(null); }}
                className={`border px-3 py-1.5 font-semibold ${authMode === 'register' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
              >
                {t('acc_register')}
              </button>
            </div>
          </div>
          {authError ? <div className="mt-3"><Notice kind="error">{authError}</Notice></div> : null}
          <form onSubmit={handleAccountAuth} className="mt-4 grid gap-3 sm:grid-cols-4">
            <input
              required
              value={authContact}
              onChange={(e) => setAuthContact(e.target.value)}
              placeholder={t('acc_contact_ph')}
              className="border border-gray-200 bg-milk px-3 py-2 text-sm"
            />
            {authMode === 'register' ? (
              <input
                required
                value={authNickname}
                onChange={(e) => setAuthNickname(e.target.value)}
                placeholder={t('acc_nick_ph')}
                className="border border-gray-200 bg-milk px-3 py-2 text-sm"
              />
            ) : null}
            <input
              type="password"
              required
              minLength={6}
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder={t('acc_pass_ph')}
              className="border border-gray-200 bg-milk px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={authBusy}
              className="bg-brand-500 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
            >
              {authBusy ? '…' : authMode === 'login' ? t('acc_login_btn') : t('acc_register_btn')}
            </button>
          </form>
        </section>
      ) : null}

      <nav aria-label={t('acc_kicker')} className="mt-6 flex flex-wrap gap-2 border-b border-gray-200 pb-4">
        {[
          { id: 'orders', label: `${t('acc_tab_orders')} (${orders.length + tailoringRequests.length})` },
          { id: 'favorites', label: `${t('saved_products')} (${products.filter((p) => favorites.includes(p.id)).length})` },
          { id: 'designs', label: `${t('saved_designs')} (${savedDesigns.length})` },
          { id: 'sizes', label: t('acc_tab_sizes') },
          { id: 'profile', label: t('acc_tab_profile') },
        ].map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            onClick={() => setTab(tabItem.id as AccountTab)}
            className={`border px-4 py-2.5 text-sm font-medium ${
              activeTab === tabItem.id ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-gray-200 bg-paper hover:border-ink'
            }`}
          >
            {tabItem.label}
          </button>
        ))}
      </nav>

      {notice ? <div className="mt-5"><Notice kind="success">{notice}</Notice></div> : null}

      {/* TAB 1: ORDERS + MULTI-ATELIER REQUESTS (9 STEPS + OFFERS + ORDER QR) */}
      {activeTab === 'orders' ? (
        <section className="mt-6 space-y-6">
          {/* Active Tailoring Requests awaiting / receiving atelier offers */}
          {tailoringRequests.length > 0 ? (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold">Заявки на индивидуальный пошив (CREATE)</h2>
              {tailoringRequests.map((req) => {
                const linkedOrder = req.confirmedOrderId ? orders.find((o) => o.id === req.confirmedOrderId) : undefined;
                const stepIdx = getTailoringProgressStep(req.status, linkedOrder?.fulfillmentStatus);
                const offeredList = req.offers.filter((o) => o.status === 'offered');
                return (
                  <article key={req.id} className="space-y-4 border border-brand-500/30 bg-paper p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 pb-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-500">
                          Заявка {req.requestNumber} · {req.city}
                        </p>
                        <h3 className="mt-1 font-display text-xl font-bold">{req.design.title}</h3>
                        <p className="text-xs text-gray-600">{req.fabricName} ({req.fabricShade})</p>
                      </div>
                      <span className="border border-brand-500/40 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-600">
                        {TAILORING_9_STEPS[stepIdx]?.label}
                      </span>
                    </div>

                    {/* 9-step tailoring progress */}
                    <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-9">
                      {TAILORING_9_STEPS.map((st, idx) => (
                        <li
                          key={st.key}
                          className={`border px-2 py-1.5 text-[10px] leading-tight ${
                            idx === stepIdx
                              ? 'border-brand-500 bg-brand-50 font-semibold text-brand-600'
                              : idx < stepIdx
                                ? 'border-ink/30 bg-milk text-ink'
                                : 'border-gray-200 bg-paper text-gray-400'
                          }`}
                        >
                          <span className="block opacity-70">{idx + 1}.</span>
                          {st.label}
                        </li>
                      ))}
                    </ol>

                    {req.status === 'awaiting_responses' ? (
                      <div className="border border-gray-200 bg-milk p-4 text-xs leading-relaxed text-gray-700">
                        <p className="font-semibold text-ink">Ваш заказ отправлен выбранным ателье!</p>
                        <p className="mt-1">
                          Сейчас мы ожидаем ответа мастеров. Обычно это занимает 10–15 минут. Вы можете спокойно выйти из
                          приложения и вернуться позже. Мы уведомим вас, когда появятся ответы.
                        </p>
                        <p className="mt-2 text-[11px] text-gray-500">
                          Отправлено ателье ({req.offers.length}): {req.offers.map((o) => o.atelierName).join(', ')}
                        </p>
                      </div>
                    ) : null}

                    {req.status === 'offers_received' && offeredList.length > 0 ? (
                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-ink">
                          Предложения от ателье ({offeredList.length}) — выберите одно:
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {offeredList.map((offer) => (
                            <div key={offer.atelierId} className="flex flex-col justify-between border border-gray-200 bg-milk p-4 text-xs">
                              <div>
                                <p className="text-sm font-bold text-ink">{offer.atelierName}</p>
                                <p className="mt-1 text-lg font-bold text-brand-500">
                                  {formatKzt(offer.proposedPriceKzt ?? 0)}
                                </p>
                                <p className="mt-0.5 text-gray-700">
                                  Срок изготовления: <strong>{offer.proposedTurnaroundDays || 'Уточняется'}</strong>
                                </p>
                                {offer.note ? <p className="mt-1 text-gray-600">{offer.note}</p> : null}
                              </div>
                              <button
                                type="button"
                                disabled={selectBusyId === `${req.id}:${offer.atelierId}`}
                                onClick={() => void handleAcceptOffer(req.id, offer.atelierId)}
                                className="mt-3 w-full bg-brand-500 py-2.5 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600 disabled:opacity-50"
                              >
                                {selectBusyId === `${req.id}:${offer.atelierId}`
                                  ? 'Подтверждение…'
                                  : 'Выбрать это ателье и подтвердить'}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {req.status === 'all_rejected' ? (
                      <Notice kind="error">
                        Все выбранные ателье отклонили заявку. Вы можете открыть дизайн в CREATE и отправить заявку другим
                        исполнителям.
                      </Notice>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}

          {/* Confirmed Orders (BUY + CREATE) */}
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-bold">{t('acc_orders_history')} ({orders.length})</h2>
            {orders.length === 0 ? (
              <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
                {t('acc_no_orders')}
              </div>
            ) : (
              orders.map((order) => {
                const mList = order.customDesign?.sizing.custom
                  ? formatMeasurementsList(order.customDesign.sizing.custom)
                  : [];
                return (
                  <article key={order.id} className="space-y-4 border border-gray-200 bg-paper p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-2xl font-bold">{order.orderNumber}</h3>
                          <span className="bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-600">
                            {order.orderType === 'custom_design' ? 'CREATE · Пошив' : 'BUY · Готовое'}
                          </span>
                          <span className="border border-gray-200 px-2.5 py-0.5 text-xs">
                            {paymentMethodLabel(order.paymentMethod)} · {paymentStatusLabel(order.paymentStatus)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-600">
                          Исполнитель: <strong>{order.atelierName}</strong> ·{' '}
                          {order.deliveryMode === 'pickup' ? 'Самовывоз' : `Доставка (${order.deliveryCity})`}
                        </p>
                        {mList.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {mList.map((m) => (
                              <span key={m.label} className="bg-milk px-2 py-0.5 text-[11px] text-gray-700">
                                {m.label}: {m.value}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-lg font-semibold">{formatKzt(order.totalKzt)}</p>
                        <p className="text-xs font-medium text-brand-600">{orderStatusLabel(order.fulfillmentStatus)}</p>
                      </div>
                    </div>

                    <OrderTimeline status={order.fulfillmentStatus} />

                    {order.paymentStatus === 'paid' ? (
                      <div className="pt-2">
                        <OrderQrBadge
                          orderNumber={order.orderNumber}
                          publicOrderCode={order.publicOrderCode}
                          qrToken={order.qrToken}
                          subtitle="Оплата подтверждена · Уникальный QR-код заказа"
                        />
                      </div>
                    ) : order.paymentStatus === 'pending' ? (
                      <div className="space-y-2 border border-gray-200 bg-milk p-4 text-xs">
                        {order.kaspiPhone ? (
                          <p>Kaspi получатель: <strong>{order.kaspiPhone}</strong> (комментарий: {order.orderNumber})</p>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => markKaspiTransferSent(order.id)}
                          className="bg-brand-500 px-4 py-2 text-xs font-semibold text-paper hover:bg-brand-600"
                        >
                          Я оплатил(а) через Kaspi — отправить на проверку
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      ) : null}

      {/* TAB 1b: SAVED PRODUCTS (STRICTLY SEPARATE FROM SAVED DESIGNS!) */}
      {activeTab === 'favorites' ? (
        <section className="mt-6">
          {products.filter((p) => favorites.includes(p.id)).length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              {t('acc_no_saved_products')}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {products
                .filter((p) => favorites.includes(p.id))
                .map((p) => (
                  <article key={p.id} className="border border-gray-200 bg-paper">
                    <Link to={`/buy/product/${p.id}`} className="block aspect-[3/4] overflow-hidden bg-gray-50">
                      <img src={p.photos[0]?.url} alt={p.title} className="h-full w-full object-cover" />
                    </Link>
                    <div className="space-y-2 p-4">
                      <h2 className="text-sm font-medium">{p.title}</h2>
                      <p className="text-sm font-semibold">{formatKzt(p.priceKzt)}</p>
                      <div className="flex gap-2">
                        <Link to={`/buy/product/${p.id}`} className="flex-1 bg-ink py-2 text-center text-xs text-paper">
                          {t('acc_buy_btn')}
                        </Link>
                        <button type="button" onClick={() => toggleFavorite(p.id)} className="border border-gray-200 px-3 py-2 text-xs">
                          {t('acc_remove_btn')}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 2: SAVED DESIGNS (PRIVATE TO OWNER — EDIT OR PURCHASE LATER) */}
      {activeTab === 'designs' ? (
        <section className="mt-6">
          {savedDesigns.length === 0 ? (
            <div className="border border-gray-200 bg-paper p-10 text-center text-sm text-gray-600">
              <p>{t('acc_no_saved_designs')}</p>
              <Link to="/create" className="mt-4 inline-block bg-brand-500 px-5 py-2.5 text-sm font-semibold text-paper">
                {t('cart_open_create')} →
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
                      <p className="text-xs text-gray-700">{t('acc_measures_label')}: {formatSizingSummary(d.sizing)}</p>
                      <p className="text-[11px] text-gray-500">{t('acc_private_only')}</p>
                    </div>
                    <div className="mt-4 flex gap-2 border-t border-gray-100 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDesignToEdit(d);
                          navigate('/create');
                        }}
                        className="flex-1 bg-ink py-2 text-center text-xs font-medium text-paper hover:bg-brand-500"
                      >
                        {t('acc_edit_order_btn')}
                      </button>
                      <button type="button" onClick={() => deleteDesignProject(d.id)} className="border border-gray-200 px-3 py-2 text-xs text-danger">
                        {t('delete')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: BODY PARAMETERS (GENDER, HEIGHT, WEIGHT, MEASUREMENTS) */}
      {activeTab === 'sizes' ? (
        <form onSubmit={handleSaveMeasures} className="mt-6 max-w-2xl space-y-6 border border-gray-200 bg-paper p-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              {t('acc_sizes_kicker')}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold">{t('acc_sizes_title')}</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-medium">{t('acc_gender_label')}</p>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGender('female')}
                    className={`border py-2.5 text-xs font-semibold ${gender === 'female' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                  >
                    {t('female')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={`border py-2.5 text-xs font-semibold ${gender === 'male' ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                  >
                    {t('male')}
                  </button>
                </div>
              </div>
              <label className="space-y-1 text-sm">
                <span className="font-medium">{t('acc_weight_label')}</span>
                <input
                  type="number"
                  min={25}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="58"
                  className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {TAILORING_MEASUREMENT_FIELDS.map((f) => (
                <label key={f.key} className="space-y-1 text-sm">
                  <span className="font-medium">
                    {localizeMeasurementLabel(f.key, f.label, lang)} {f.requiredForTailoring ? <span className="text-brand-500">*</span> : null}
                  </span>
                  <input
                    type="number"
                    min={20}
                    max={250}
                    placeholder={f.placeholder}
                    value={measures[f.key] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.trim() === '' ? undefined : Number(e.target.value);
                      setMeasures((prev) => ({ ...prev, [f.key]: v }));
                    }}
                    className="w-full border border-gray-200 bg-milk px-3.5 py-2.5 text-sm"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="border-t border-gray-200 pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-600">{t('acc_for_buy_label')}</p>
            <div className="mt-2 grid grid-cols-6 gap-2">
              {STANDARD_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setStdSize(sz)}
                  className={`border py-2 text-sm font-semibold ${stdSize === sz ? 'border-ink bg-ink text-paper' : 'border-gray-200 bg-milk'}`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="bg-brand-500 px-6 py-3 text-sm font-semibold text-paper hover:bg-brand-600">
            {t('acc_save_body_btn')}
          </button>
        </form>
      ) : null}

      {/* TAB 4: PROFILE, PHOTO, CONTACT & PASSWORD */}
      {activeTab === 'profile' ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleSaveProfile} className="space-y-4 border border-gray-200 bg-paper p-6 text-sm">
            <h2 className="font-display text-2xl font-bold">{t('acc_profile_title')}</h2>
            <div>
              <label htmlFor="p-avatar" className="block text-xs font-semibold text-gray-700">{t('acc_photo_label')}</label>
              <input
                id="p-avatar"
                type="file"
                accept="image/*"
                disabled={avatarBusy}
                onChange={(e) => void handleUploadAvatar(e)}
                className="mt-1 w-full text-xs"
              />
            </div>
            <div>
              <label htmlFor="p-nick" className="block text-xs font-semibold text-gray-700">{t('acc_nick_ph')}</label>
              <input id="p-nick" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="p-email" className="block text-xs font-semibold text-gray-700">{t('acc_email_label')}</label>
              <input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="p-phone" className="block text-xs font-semibold text-gray-700">{t('acc_phone_label')}</label>
              <input id="p-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <div>
              <label htmlFor="p-city" className="block text-xs font-semibold text-gray-700">{t('acc_city_label')}</label>
              <input id="p-city" value={city} onChange={(e) => setCity(e.target.value)} className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5" />
            </div>
            <button type="submit" className="bg-brand-500 px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-600">
              {t('acc_save_profile_btn')}
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="h-fit space-y-4 border border-gray-200 bg-paper p-6 text-sm">
            <h2 className="font-display text-2xl font-bold">{t('acc_pass_title')}</h2>
            {passError ? <Notice kind="error">{passError}</Notice> : null}
            <div>
              <label htmlFor="pw-curr" className="block text-xs font-semibold text-gray-700">{t('acc_curr_pass')}</label>
              <input
                id="pw-curr"
                type="password"
                required
                value={currPass}
                onChange={(e) => setCurrPass(e.target.value)}
                className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5"
              />
            </div>
            <div>
              <label htmlFor="pw-new" className="block text-xs font-semibold text-gray-700">{t('acc_new_pass')}</label>
              <input
                id="pw-new"
                type="password"
                required
                minLength={6}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                className="mt-1 w-full border border-gray-200 bg-milk px-3.5 py-2.5"
              />
            </div>
            <button
              type="submit"
              disabled={passBusy || !registeredUser}
              className="bg-ink px-6 py-3 text-xs font-semibold uppercase tracking-wider text-paper hover:bg-brand-500 disabled:opacity-50"
            >
              {passBusy ? t('acc_saving') : t('acc_change_pass_btn')}
            </button>
          </form>
        </div>
      ) : null}
    </main>
  );
}
